import type { EngineInterface, Register } from 'claude-code'

import { expandPath, findCreates, hasIssueLink, optedIn, repoFromRemote } from './detect'

const HOW =
  'Every pull request in this repo links a GitHub issue. Find the issue this work belongs to (gh issue list --search "<words>" --state open, epics and tracking issues included); ' +
  'if none fits, open one from the repo\'s issue templates first. Then put the link on its own line in the PR body: ' +
  '"Closes #N" (or Fixes / Resolves) when this PR finishes the issue, "Refs #N" (or Part of #N) when it is one step of it. ' +
  'Never link an unrelated issue just to pass. The link-issue skill walks through this.'

// Which repo a command acts on: its --repo flag, else the session folder's origin remote.
async function repoOf($: EngineInterface, flag?: string) {
  if (flag) return flag.replace(/^https?:\/\/[^/]+\//, '').toLowerCase()
  const r = await $.process.run(['git', 'remote', 'get-url', 'origin'])
  return r.exitCode === 0 ? repoFromRemote(r.stdout) : undefined
}

export const register: Register = (on, options) => {
  const repos = String(options.repos ?? '').trim()

  on('tool.call', async ($, e, next) => {
    if (!repos) return next(e)

    if (e.tool.startsWith('mcp__') && /create_pull_request$/.test(e.tool)) {
      const input = e as unknown as { owner?: string; repo?: string; body?: string }
      const repo = input.owner && input.repo ? `${input.owner}/${input.repo}` : undefined
      if (!optedIn(repos, repo) || hasIssueLink(String(input.body ?? ''))) return next(e)
      return { deny: `issue-linked-pr: this pull request's body links no issue. ${HOW}` }
    }

    if (e.tool !== 'Bash' && e.tool !== 'PowerShell') return next(e)
    const creates = findCreates(e.command)
    if (!creates.length) return next(e)

    for (const c of creates) {
      if (!optedIn(repos, await repoOf($, c.repo))) continue
      let body = c.body
      let file = c.bodyFile
      if (file === '-') body = e.command // a heredoc or pipe on the same line
      else if (file) {
        // $.env.get takes literal names only, so these are the variables a path can use.
        const vars = {
          HOME: await $.env.get('HOME'),
          USERPROFILE: await $.env.get('USERPROFILE'),
          TEMP: await $.env.get('TEMP'),
          TMP: await $.env.get('TMP'),
          TMPDIR: await $.env.get('TMPDIR'),
          RUNNER_TEMP: await $.env.get('RUNNER_TEMP'),
          APPDATA: await $.env.get('APPDATA'),
          LOCALAPPDATA: await $.env.get('LOCALAPPDATA'),
        }
        file = expandPath(file, vars)
        body = await $.fs.read(file).then(String, () => undefined)
      }
      if (body === undefined) {
        const why = c.fill
          ? '--fill takes the body from commit messages, which this check cannot see'
          : c.web
            ? '--web writes the body in the browser, which this check cannot see'
            : file
              ? `the body file ${file === c.bodyFile ? file : `${c.bodyFile} (read as ${file})`} could not be read. Pass --body-file a literal absolute path, or the body with --body`
              : 'it has no --body or --body-file'
        const fix = file ? '' : ' Pass the body with --body or --body-file.'
        return { deny: `issue-linked-pr: gh pr create was refused: ${why}.${fix} ${HOW}` }
      }
      if (!hasIssueLink(body)) return { deny: `issue-linked-pr: gh pr create was refused: its body links no issue. ${HOW}` }
    }
    return next(e)
  }).catch(($, e, next) =>
    // Fail open: a broken check must not block every PR; the repo's own CI check is the backstop.
    next(e),
  )
}
