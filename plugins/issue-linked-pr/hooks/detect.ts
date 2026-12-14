// Reads `gh pr create` out of a shell line and says where its body comes from.

// GitHub's closing keywords, plus Refs / Part of for a step that must not close the issue.
// The reference is #N, owner/repo#N, or a full issues URL.
const LINK =
  /\b(close[sd]?|fix(e[sd])?|resolve[sd]?|refs?|part\s+of)\b:?\s+(([\w.-]+\/[\w.-]+)?#\d+|https?:\/\/\S+\/issues\/\d+)/i

export const hasIssueLink = (text: string) => LINK.test(text)

type Tok = { text: string; sep: boolean }

// Splits a shell line into words, keeping quoted text (heredocs inside "$(...)" included) as one word.
// Separators (&& || ; | newline) outside quotes become their own tokens.
export function tokenize(cmd: string): Tok[] {
  const out: Tok[] = []
  let cur = ''
  let has = false
  const push = () => {
    if (has) out.push({ text: cur, sep: false })
    cur = ''
    has = false
  }
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i]!
    if (c === "'") {
      const end = cmd.indexOf("'", i + 1)
      const stop = end < 0 ? cmd.length : end
      cur += cmd.slice(i + 1, stop)
      has = true
      i = stop
    } else if (c === '"') {
      has = true
      let depth = 0
      for (i++; i < cmd.length; i++) {
        const d = cmd[i]!
        if (d === '\\' || d === '`') {
          cur += cmd[++i] ?? ''
          continue
        }
        if (d === '(' && cmd[i - 1] === '$') depth++
        else if (d === ')' && depth > 0) depth--
        else if (d === '"' && depth === 0) break
        cur += d
      }
    } else if (/\s/.test(c) && c !== '\n') {
      push()
    } else if (c === '\n' || c === ';' || c === '&' || c === '|') {
      push()
      if ((c === '&' || c === '|') && cmd[i + 1] === c) i++
      out.push({ text: c, sep: true })
    } else {
      cur += c
      has = true
    }
  }
  push()
  return out
}

export type Create = {
  body?: string // inline --body text
  bodyFile?: string // --body-file path; '-' means stdin
  fill: boolean // --fill / --fill-first / --fill-verbose: body from commits
  web: boolean // --web: body written in the browser
  repo?: string // --repo / -R
}

const flagValue = (toks: Tok[], i: number, long: string, short?: string) => {
  const t = toks[i]!.text
  if (t === long || (short && t === short)) return toks[i + 1] && !toks[i + 1]!.sep ? toks[i + 1]!.text : ''
  if (t.startsWith(long + '=')) return t.slice(long.length + 1)
  return undefined
}

// Every `gh pr create` in the line, with what it says about its body.
export function findCreates(cmd: string): Create[] {
  const toks = tokenize(cmd)
  const found: Create[] = []
  let start = true
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!
    if (t.sep) {
      start = true
      continue
    }
    if (start && /^\w+=/.test(t.text)) continue // FOO=1 gh ...
    const isCreate = start && t.text === 'gh' && toks[i + 1]?.text === 'pr' && toks[i + 2]?.text === 'create'
    start = false
    if (!isCreate) continue
    const c: Create = { fill: false, web: false }
    let j = i + 3
    for (; j < toks.length && !toks[j]!.sep; j++) {
      const x = toks[j]!.text
      const body = flagValue(toks, j, '--body', '-b')
      const file = flagValue(toks, j, '--body-file', '-F')
      const repo = flagValue(toks, j, '--repo', '-R')
      if (body !== undefined) c.body = body
      else if (file !== undefined) c.bodyFile = file
      else if (repo !== undefined) c.repo = repo
      else if (/^--fill(-first|-verbose)?$/.test(x) || x === '-f') c.fill = true
      else if (x === '--web' || x === '-w') c.web = true
    }
    found.push(c)
    i = j - 1
  }
  return found
}

// The shell would expand these before gh reads the file: $VAR, ${VAR}, $env:VAR, %VAR% and a leading ~.
const VAR_RE = /\$[Ee][Nn][Vv]:(\w+)|\$\{(\w+)\}|\$(\w+)|%(\w+)%/g

// The path with its variables filled in from vars (names matched case-insensitively, as Windows does); an unset one stays as written.
export function expandPath(path: string, vars: Record<string, string | undefined>) {
  const home = vars.HOME ?? vars.USERPROFILE
  const get = (n: string) => vars[n] ?? Object.entries(vars).find(([k]) => k.toUpperCase() === n.toUpperCase())?.[1]
  const out = path.replace(VAR_RE, (all, a, b, c, d) => get(a ?? b ?? c ?? d) ?? all)
  return home && /^~([\/\\]|$)/.test(out) ? home + out.slice(1) : out
}

// owner/repo from a git remote URL (https or ssh), lower-cased.
export function repoFromRemote(url: string) {
  const m = url.trim().match(/[/:]([\w.-]+)\/([\w.-]+?)(\.git)?\/?$/)
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : undefined
}

// Whether the comma-separated opt-in list covers this repo. Empty means off, * means any.
export function optedIn(list: string, repo: string | undefined) {
  const names = list
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
  if (names.includes('*')) return true
  return !!repo && names.includes(repo.toLowerCase())
}
