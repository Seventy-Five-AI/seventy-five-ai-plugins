#!/usr/bin/env node
// Finishes a linked git worktree when its Claude Code session ends: pushes its branch (never opens a PR)
// and removes the worktree if it is clean. The branch is always kept.
//   node worktree-finish.mjs --detach --repos owner/repo,other/repo   (what the mod runs; re-runs itself detached)
//   node worktree-finish.mjs --run <worktree> --repos <list> [--dry-run]   (by hand)
// --repos: comma-separated owner/repo names, or * for any. Log: $CLAUDE_PLUGIN_DATA/worktree-finish.log
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const LOG = path.join(process.env.CLAUDE_PLUGIN_DATA || path.join(os.tmpdir(), 'worktree-subagents'), 'worktree-finish.log')

function log(msg) {
  fs.mkdirSync(path.dirname(LOG), { recursive: true })
  fs.appendFileSync(LOG, `${new Date().toISOString()} ${msg}\n`)
}
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

// owner/repo from any remote URL: https://host/owner/repo(.git), git@host:owner/repo(.git), ssh://...
export const repoOf = url => (String(url).match(/[:/]([^/:]+\/[^/]+?)(?:\.git)?\/?$/) || [])[1]
export const isAllowed = (repo, list) =>
  list.split(',').map(s => s.trim().toLowerCase()).some(r => r === '*' || (repo && r === repo.toLowerCase()))

function finish(dir, repos, dryRun) {
  const tag = `[${dir}]${dryRun ? ' (dry run)' : ''}`
  let top, gitDir, commonDir
  try {
    top = git(dir, 'rev-parse', '--show-toplevel')
    gitDir = path.resolve(dir, git(dir, 'rev-parse', '--git-dir'))
    commonDir = path.resolve(dir, git(dir, 'rev-parse', '--git-common-dir'))
  } catch {
    return log(`${tag} skip: not a git repo`)
  }
  if (gitDir === commonDir) return log(`${tag} skip: main checkout, not a linked worktree`)

  let origin = ''
  try { origin = git(top, 'remote', 'get-url', 'origin') } catch { return log(`${tag} skip: no origin remote`) }
  const repo = repoOf(origin)
  if (!isAllowed(repo, repos)) return log(`${tag} skip: ${repo || 'origin'} is not in allowedRepos`)

  const branch = git(top, 'rev-parse', '--abbrev-ref', 'HEAD')
  let base = 'main'
  try { base = git(top, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD').replace(/^origin\//, '') } catch {}
  if (branch === 'HEAD' || branch === base) return log(`${tag} skip: on ${branch}, no task branch`)

  // Never destroy work: uncommitted changes or ignored env files keep the worktree.
  const dirty = git(top, 'status', '--porcelain')
  if (dirty) return log(`${tag} keep: uncommitted changes on ${branch}`)
  const envFiles = git(top, 'status', '--porcelain', '--ignored').split('\n').filter(l => /^!! (.*\/)?\.env/.test(l))
  if (envFiles.length) return log(`${tag} keep: ignored env files would be deleted (${envFiles.length})`)

  git(top, 'fetch', '-q', 'origin', base)
  const ahead = git(top, 'log', '--format=%h', `origin/${base}..HEAD`)
  if (ahead) {
    let unpushed = 'no upstream'
    try { unpushed = git(top, 'log', '--format=%h', `origin/${branch}..HEAD`) } catch {}
    if (!unpushed) log(`${tag} ${branch} already pushed`)
    else if (dryRun) log(`${tag} would push ${branch}`)
    else {
      // A session ending is not "ready": push so the work is safe, and leave the PR to be opened when it is.
      git(top, 'push', '-u', 'origin', branch)
      log(`${tag} pushed ${branch}; no PR opened`)
    }
  } else log(`${tag} nothing committed on ${branch} beyond ${base}`)
  remove(top, commonDir, tag, dryRun)
}

function remove(top, commonDir, tag, dryRun) {
  if (dryRun) return log(`${tag} would remove worktree ${top}`)
  const mainRepo = path.dirname(commonDir)
  // The exiting session may still hold the directory open on Windows: retry for about 30 s.
  for (let i = 0; i < 6; i++) {
    try {
      // A remove that unregistered the worktree but hit a locked file leaves the folder: finish deleting it.
      if (i > 0 && !git(mainRepo, 'worktree', 'list', '--porcelain').includes(top.replace(/\\/g, '/'))) {
        fs.rmSync(top, { recursive: true, force: true, maxRetries: 3, retryDelay: 1000 })
      } else git(mainRepo, 'worktree', 'remove', top)
      return log(`${tag} removed worktree ${top} (branch kept)`)
    } catch (e) {
      if (i === 5) return log(`${tag} could not remove worktree: ${String(e.stderr || e.message).trim()}`)
      sleep(5000)
    }
  }
}

const args = process.argv.slice(2)
const opt = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const repos = opt('--repos') || ''

if (args.includes('--self-test')) {
  const { strict: assert } = await import('node:assert')
  assert.equal(repoOf('https://github.com/acme/app.git'), 'acme/app')
  assert.equal(repoOf('git@github.com:acme/app.git'), 'acme/app')
  assert.equal(repoOf('ssh://git@gitlab.example.com/acme/app'), 'acme/app')
  assert(isAllowed('Acme/App', 'other/x, acme/app'))
  assert(isAllowed('any/thing', '*'))
  assert(!isAllowed('acme/app', ''))
  assert(!isAllowed(undefined, 'acme/app'))
  console.log('worktree-finish self-test passed')
} else if (args.includes('--run')) {
  const dir = path.resolve(opt('--run') || '.')
  try { finish(dir, repos, args.includes('--dry-run')) } catch (e) { log(`[${dir}] error: ${String(e.stderr || e.message || e).trim()}`) }
} else if (args.includes('--detach') && repos) {
  // Session-end hooks are killed fast, so hand the work to a detached copy and exit at once.
  spawn(process.execPath, [fileURLToPath(import.meta.url), '--run', process.cwd(), '--repos', repos], {
    cwd: os.tmpdir(), // not the worktree: on Windows a process inside a folder keeps it from being deleted
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  }).unref()
}
