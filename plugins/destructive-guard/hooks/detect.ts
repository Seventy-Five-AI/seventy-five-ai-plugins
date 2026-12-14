// Finds the irreversible commands in a shell command line. Each finding names
// what would be lost and the safer way to get the same job done.

import { name, parse, type Cmd, type Shell, type Word } from './shell'

export const RULES = [
  'sql-drop',
  'prisma-reset',
  'prisma-accept-data-loss',
  'rds-skip-final-snapshot',
  'cloudformation-delete-stack',
  's3-destroy',
  'cdk-destroy',
  'terraform-destroy',
  'git-force-push',
  'git-reset-hard',
  'git-clean',
  'rm-rf',
] as const
export type Rule = (typeof RULES)[number]

// `unsure`: the guard could not tell whether anything would be lost (git status failed).
export type Finding = { rule: Rule; what: string; alt: string; unsure?: true }

export type Ctx = {
  /** The session's working directory: the workspace. */
  workspace: string
  home?: string
  /** Temporary folders, where a recursive delete is routine. */
  temps: string[]
  /** Runs git with these arguments in `cwd`; `code` is its exit status. */
  git: (args: string[], cwd: string) => Promise<{ code: number; out: string }>
  off: ReadonlySet<string>
}

// The directory later commands run in, after any `cd` in the same line; null once it is unknown.
type Walk = Ctx & { cwd: string | null; found: Finding[] }

export async function findDestructive(command: string, shell: Shell, ctx: Ctx): Promise<Finding[]> {
  const walk: Walk = { ...ctx, cwd: ctx.workspace, found: [] }
  await scan(command, shell, walk, 0)
  const seen = new Set<string>()
  return walk.found.filter(f => !ctx.off.has(f.rule) && !seen.has(f.what) && seen.add(f.what))
}

const ASSIGN = /^[A-Za-z_]\w*=/
const WRAPPERS = new Set(['sudo', 'command', 'builtin', 'exec', 'time', 'nohup', 'nice', '&', '{', '!', 'call'])
const SQL_CLIENTS = new Set(['psql', 'mysql', 'mariadb', 'sqlite3'])
// Launchers that run a tool named later on their line: a container's SQL client, a package's CLI.
const LAUNCHED: Record<string, Set<string>> = {}
for (const l of ['docker', 'podman', 'kubectl', 'oc']) LAUNCHED[l] = SQL_CLIENTS
for (const l of ['npx', 'pnpx', 'bunx', 'pnpm', 'yarn', 'npm', 'bun', 'dotenv']) LAUNCHED[l] = new Set(['prisma', 'cdk'])
const PRINTERS = new Set(['echo', 'printf', 'cat', 'write-output', 'write', 'type'])
const SQL = /\b(?:DROP\s+(?:DATABASE|TABLE|SCHEMA)|TRUNCATE)\b/i

async function scan(src: string, shell: Shell, w: Walk, depth: number): Promise<void> {
  if (depth > 4) return
  for (const pipe of parse(src, shell))
    for (const [i, cmd] of pipe.entries()) {
      for (const s of cmd.subs) await scan(s, shell, w, depth + 1) // $(...) runs too
      await command(cmd, pipe.slice(0, i), shell, w, depth)
    }
}

async function command(cmd: Cmd, before: Cmd[], shell: Shell, w: Walk, depth: number): Promise<void> {
  let ws = cmd.words
  for (;;) {
    const n = name(ws[0]?.text)
    if (shell === 'bash' && ws[0] && ASSIGN.test(ws[0].text)) ws = ws.slice(1)
    else if (WRAPPERS.has(n)) {
      ws = ws.slice(1)
      while (ws[0]?.text.startsWith('-')) ws = ws.slice(1)
    } else if (n === 'env' && ws.length > 1) {
      ws = ws.slice(1)
      while (ws[0] && (ws[0].text.startsWith('-') || ASSIGN.test(ws[0].text))) ws = ws.slice(1)
    } else break
  }
  let n = name(ws[0]?.text)
  const launched = LAUNCHED[n]
  if (launched) {
    const at = ws.findIndex((x, k) => k > 0 && launched.has(name(x.text)))
    if (at > 0) {
      ws = ws.slice(at)
      n = name(ws[0]?.text)
    }
  }
  if (!ws[0]) return
  const args = ws.slice(1).map(x => x.text)
  const add = (rule: Rule, what: string, alt: string, unsure = false) => w.found.push(unsure ? { rule, what, alt, unsure } : { rule, what, alt })

  if (n === 'cd' || n === 'pushd' || n === 'chdir' || n === 'set-location' || n === 'sl') {
    const to = ws.slice(1).find(x => !x.text.startsWith('-'))
    w.cwd = to ? resolveTarget(to, w, w.cwd) : (w.home ?? null)
  } else if (/^(?:ba|z|da|k)?sh$/.test(n)) {
    const at = args.findIndex(a => /^-[a-z]*c$/.test(a))
    const script = args[at + 1]
    if (at >= 0 && script !== undefined) await scan(script, 'bash', w, depth + 1)
  } else if (n === 'pwsh' || n === 'powershell') {
    const at = args.findIndex(a => /^-c(?:o(?:m(?:m(?:a(?:n(?:d)?)?)?)?)?)?$/i.test(a))
    if (at >= 0) await scan(args.slice(at + 1).join(' '), 'pwsh', w, depth + 1)
  } else if (n === 'eval') {
    await scan(args.join(' '), shell, w, depth + 1)
  } else if (SQL_CLIENTS.has(n)) {
    // SQL arrives as an argument (-c, -e, sqlite3's own), a heredoc or here-string, or piped from echo/printf/cat.
    const piped = before.filter(b => PRINTERS.has(name(b.words[0]?.text)) || (shell === 'pwsh' && b.words.length === 1))
    const texts = [...args, ...cmd.stdin, ...piped.flatMap(b => [...b.words.map(x => x.text), ...b.stdin])]
    const m = texts.map(t => SQL.exec(t)).find(Boolean)
    if (m)
      add(
        'sql-drop',
        `runs ${m[0].replace(/\s+/g, ' ').toUpperCase()} through ${n}, and dropped or truncated data is gone unless there is a backup`,
        'back it up first (pg_dump, mysqldump or sqlite3 .backup), and check the host and database name point at a disposable copy',
      )
  } else if (n === 'prisma') {
    if (has(args, 'migrate', 'reset') || has(args, 'db', 'push', '--force-reset'))
      add(
        'prisma-reset',
        'drops and recreates the database through Prisma, deleting all of its data',
        'add a migration instead (prisma migrate dev --create-only, then review the SQL), and reset only a local development database',
      )
    else if (has(args, 'db', 'push', '--accept-data-loss'))
      add(
        'prisma-accept-data-loss',
        'pushes a schema change that Prisma warned will lose data (db push --accept-data-loss)',
        'write a migration with prisma migrate dev --create-only and edit its SQL so the data is kept (copy a column before dropping it), then apply that',
      )
  } else if (n === 'aws') {
    if (has(args, 'rds', '--skip-final-snapshot') && (args.includes('delete-db-instance') || args.includes('delete-db-cluster')))
      add(
        'rds-skip-final-snapshot',
        'deletes an RDS database with --skip-final-snapshot, so no final snapshot is kept',
        'drop --skip-final-snapshot and pass --final-db-snapshot-identifier <name> so a final snapshot is kept',
      )
    if (has(args, 'cloudformation', 'delete-stack'))
      add(
        'cloudformation-delete-stack',
        'deletes a CloudFormation stack and every resource in it that has no DeletionPolicy of Retain or Snapshot',
        'list what it would delete first (aws cloudformation describe-stack-resources), set DeletionPolicy: Retain or Snapshot on databases and buckets, or turn on termination protection',
      )
    const s3 = args.includes('s3')
    if ((s3 && has(args, 'rb', '--force')) || (s3 && has(args, 'rm', '--recursive') && !args.includes('--dryrun')))
      add(
        's3-destroy',
        args.includes('rb') ? 'deletes an S3 bucket and every object in it' : 'deletes every S3 object under the prefix',
        'see what would go first with aws s3 rm <s3-uri> --recursive --dryrun, and keep versioning on the bucket so a delete can be undone',
      )
  } else if (n === 'cdk') {
    if (args.find(a => !a.startsWith('-')) === 'destroy')
      add(
        'cdk-destroy',
        'deletes the CDK stack and its resources (all but those with a RETAIN or SNAPSHOT removal policy)',
        'check what it would remove with cdk diff, and set removalPolicy: RemovalPolicy.RETAIN or SNAPSHOT on stateful resources first',
      )
  } else if (n === 'terraform' || n === 'tofu') {
    const sub = args.find(a => !a.startsWith('-'))
    if (sub === 'destroy' || (sub === 'apply' && args.some(a => a === '-destroy' || a === '--destroy')))
      add(
        'terraform-destroy',
        `destroys every resource in this ${n === 'tofu' ? 'OpenTofu' : 'Terraform'} state`,
        `preview it with ${n} plan -destroy, limit it with -target=<address>, and add lifecycle { prevent_destroy = true } to stateful resources`,
      )
  } else if (n === 'git') {
    await git(args, w, add)
  } else if (shell === 'bash' ? n === 'rm' : /^(?:remove-item|rm|ri|del|erase|rd|rmdir)$/.test(n)) {
    rm(ws.slice(1), shell, w, add)
  }
}

const has = (a: string[], ...xs: string[]) => xs.every(x => a.includes(x))
const shortHas = (a: string, letter: string) => /^-[a-zA-Z]+$/.test(a) && a.includes(letter)

// ---------------------------------------------------------------- git

async function git(args: string[], w: Walk, add: (rule: Rule, what: string, alt: string, unsure?: boolean) => void) {
  let dir = w.cwd
  let i = 0
  for (; i < args.length && args[i]?.startsWith('-'); i++) {
    const a = args[i] ?? ''
    if (a === '-C') dir = resolvePath(args[++i] ?? '.', w, dir)
    else if (a === '-c' || /^--(?:git-dir|work-tree|namespace|exec-path)$/.test(a)) i++
  }
  const sub = args[i]
  const rest = args.slice(i + 1)
  const run = async (gargs: string[]) => (dir ? w.git(gargs, dir) : { code: 1, out: '' })
  const lines = (out: string) => out.split('\n').filter(l => l.trim())

  if (sub === 'push') {
    let force = false
    let all = false
    const pos: string[] = []
    for (let j = 0; j < rest.length; j++) {
      const a = rest[j] ?? ''
      if (a === '--') {
        pos.push(...rest.slice(j + 1))
        break
      }
      if (a === '--force' || a.startsWith('--force-with-lease') || shortHas(a, 'f')) force = true
      else if (a === '--all' || a === '--mirror' || a === '--branches') all = true
      else if (/^(?:-o|--push-option|--repo|--receive-pack|--exec)$/.test(a)) j++
      else if (!a.startsWith('-')) pos.push(a)
    }
    const remote = pos[0] ?? 'origin'
    const refs = pos.slice(1).filter(r => force || r.startsWith('+'))
    if (!refs.length && !(force && (pos.length < 2 || all))) return
    const dests: string[] = []
    if (all) dests.push('every branch')
    if (force && pos.length < 2 && !all) dests.push((await run(['rev-parse', '--abbrev-ref', 'HEAD'])).out.trim() || 'the current branch')
    for (const r of refs) {
      const spec = r.replace(/^\+/, '')
      const dst = (spec.includes(':') ? spec.slice(spec.lastIndexOf(':') + 1) : spec).replace(/^refs\/heads\//, '')
      if (dst === 'HEAD') dests.push((await run(['rev-parse', '--abbrev-ref', 'HEAD'])).out.trim() || 'the current branch')
      else if (dst) dests.push(dst) // `:branch` deletes a branch: not a force push
    }
    const head = (await run(['symbolic-ref', '--short', `refs/remotes/${remote}/HEAD`])).out.trim()
    const protectedNames = new Set(['main', 'master', head.replace(`${remote}/`, '')].filter(Boolean))
    const hit = dests.find(d => d === 'every branch' || d === 'the current branch' || protectedNames.has(d))
    if (hit)
      add(
        'git-force-push',
        `force-pushes to ${hit === 'every branch' || hit === 'the current branch' ? hit : `${hit} (the default branch)`}, rewriting shared history: commits others pushed there are dropped from it`,
        'push the work to a feature branch and open a pull request; if the default branch really must be rewritten, fetch first and use --force-with-lease',
      )
  } else if (sub === 'reset' && rest.includes('--hard')) {
    const st = await run(['status', '--porcelain', '--untracked-files=no'])
    const n = lines(st.out).length
    if (st.code !== 0 || n)
      add(
        'git-reset-hard',
        st.code !== 0 ? 'runs git reset --hard, and the guard could not check for uncommitted changes' : `discards uncommitted changes in ${n} tracked file${n === 1 ? '' : 's'} (git reset --hard)`,
        'save them first with git stash push (git stash pop brings them back) or commit them to a work-in-progress branch',
        st.code !== 0,
      )
  } else if (sub === 'clean' && rest.some(a => a === '--force' || shortHas(a, 'f')) && !rest.some(a => a === '--dry-run' || shortHas(a, 'n'))) {
    const paths: string[] = []
    for (let j = 0; j < rest.length; j++) {
      const a = rest[j] ?? ''
      if (a === '-e' || a === '--exclude') j++
      else if (!a.startsWith('-')) paths.push(a)
    }
    const st = await run(['status', '--porcelain', '--untracked-files=all', '--', ...paths])
    const n = lines(st.out).filter(l => l.startsWith('??')).length
    if (st.code !== 0 || n)
      add(
        'git-clean',
        st.code !== 0 ? 'runs git clean, and the guard could not check for untracked files' : `deletes ${n} untracked file${n === 1 ? '' : 's'} that git has no copy of (git clean)`,
        'list them first with git clean -n and the same flags, or keep them with git stash push --include-untracked',
        st.code !== 0,
      )
  }
}

// ---------------------------------------------------------------- rm -rf

const PWSH_VALUE_PARAMS = /^-(?:include|exclude|filter|credential|stream)$/i

function rm(words: Word[], shell: Shell, w: Walk, add: (rule: Rule, what: string, alt: string) => void) {
  const targets: Word[] = []
  let recursive = false
  let rest = false
  for (let j = 0; j < words.length; j++) {
    const x = words[j] as Word
    const a = x.text
    if (rest || !a.startsWith('-') || a === '-') targets.push(x)
    else if (a === '--') rest = true
    else if (shell === 'bash' ? a === '--recursive' || shortHas(a, 'r') || shortHas(a, 'R') : /^-r(?:e(?:c(?:u(?:r(?:s(?:e)?)?)?)?)?)?$/i.test(a)) recursive = true
    else if (shell === 'pwsh' && PWSH_VALUE_PARAMS.test(a)) j++
  }
  if (!recursive) return
  for (const t of targets) {
    const what = dangerousTarget(t, w)
    if (what)
      add(
        'rm-rf',
        `recursively deletes ${what}`,
        'delete only the exact folder you mean, inside the workspace, or move it aside first (mv it to a temporary folder) and delete it once nothing is missed',
      )
  }
}

// Why deleting this path is dangerous, or undefined when it is not (or cannot be told).
function dangerousTarget(t: Word, w: Walk): string | undefined {
  const raw = t.text.replace(/[\\/]\*$/, '') || '/'
  const abs = resolveTarget(t, w, w.cwd)
  if (abs === null) return undefined
  const label = `${raw}`
  if (abs === '/' || /^[a-z]:\/?$/.test(abs)) return `${label} (a filesystem or drive root)`
  if (w.home && same(abs, norm(w.home))) return `${label} (your home folder)`
  if (w.temps.some(d => within(abs, norm(d))) || /^(?:\/tmp|\/var\/tmp|\/private\/tmp|\/private\/var\/folders|\/var\/folders)(?:\/|$)/.test(abs) || /\/appdata\/local\/temp(?:\/|$)/i.test(abs))
    return undefined
  const ws = norm(w.workspace)
  if (same(abs, ws)) return `${label} (the whole workspace)`
  if (!within(abs, ws)) return `${label} (outside the workspace ${w.workspace})`
  return undefined
}

// The absolute, normalized path a word names, or null when a variable or glob in it can't be read.
function resolveTarget(t: Word, w: Walk, cwd: string | null): string | null {
  let p = t.text.replace(/[\\/]\*$/, '') || '/'
  const homeRef = /^(?:~|\$HOME|\$\{HOME\}|\$env:(?:HOME|USERPROFILE))(?=$|[\\/])/i
  if (homeRef.test(p)) {
    if (!w.home) return null
    p = w.home + p.replace(homeRef, '')
  } else if (/\$/.test(t.live) || p.startsWith('~') || p.includes('\u0001')) return null
  return resolvePath(p, w, cwd)
}

function resolvePath(p: string, w: Walk, cwd: string | null): string | null {
  const windows = /^[a-z]:/i.test(w.workspace)
  let s = p.replace(/\\/g, '/')
  if (windows) s = s.replace(/^\/(?:mnt\/)?([a-z])(?=\/|$)/i, '$1:') // Git Bash /c/..., WSL /mnt/c/...
  if (!(s.startsWith('/') || /^[a-z]:\//i.test(s) || /^[a-z]:$/i.test(s))) {
    if (cwd === null) return null
    s = `${cwd.replace(/\\/g, '/')}/${s}`
  }
  return norm(s)
}

export function norm(p: string): string {
  const s = p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d: string) => `${d.toLowerCase()}:`)
  const drive = /^[a-z]:/.exec(s)?.[0] ?? ''
  const out: string[] = []
  for (const part of s.slice(drive.length).split('/')) {
    if (!part || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return `${drive}/${out.join('/')}`
}

const fold = (p: string) => (/^[a-z]:/.test(p) ? p.toLowerCase() : p) // Windows paths ignore case
const same = (a: string, b: string) => fold(a) === fold(b)
const within = (child: string, parent: string) => same(child, parent) || fold(child).startsWith(fold(parent).replace(/\/$/, '') + '/')
