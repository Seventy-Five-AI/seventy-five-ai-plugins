// Finds the parts of a shell command that would print a secret to its output,
// which is what the conversation sees. The command is split into pipelines and
// simple commands the way the shell would, so a secret-reading command quoted
// inside `echo "..."`, a commit message or a heredoc is text, not a command.
// Each finding names what would be printed, never a value.

export type Shell = 'bash' | 'pwsh'

// live: the parts the shell expands ($VAR, $(...)); single-quoted text is left out.
type Word = { text: string; live: string }
type Cmd = { words: Word[]; subs: string[]; toFile: boolean }
type Pipeline = Cmd[]

const SUB = '\u0001' // stands in for a $(...) inside a word

export function parse(src: string, shell: Shell): Pipeline[] {
  const pipelines: Pipeline[] = []
  let pipe: Cmd[] = []
  let cmd: Cmd = { words: [], subs: [], toFile: false }
  let word: Word | null = null
  let redir: 'out' | 'in' | 'skip' | null = null
  const heredocs: { delim: string; strip: boolean }[] = []
  const esc = shell === 'pwsh' ? '`' : '\\'

  const add = (text: string, live = text) => {
    word ??= { text: '', live: '' }
    word.text += text
    word.live += live
  }
  const endWord = () => {
    if (!word) return
    const w: Word = word
    word = null
    if (redir === 'out') cmd.toFile ||= !/^(?:&[12]|\/dev\/(?:stdout|stderr|tty)|con:?)$/i.test(w.text)
    else if (redir !== 'skip') cmd.words.push(w) // `cat < .env` reads the file like an argument
    redir = null
  }
  const endCmd = () => {
    endWord()
    if (cmd.words.length || cmd.subs.length) pipe.push(cmd)
    cmd = { words: [], subs: [], toFile: false }
  }
  const endPipe = () => {
    endCmd()
    if (pipe.length) pipelines.push(pipe)
    pipe = []
  }
  // Reads a balanced $( ... ) starting just after the "(", returning its body and the index of ")".
  const balanced = (from: number): [string, number] => {
    let depth = 1
    for (let j = from; j < src.length; j++) {
      const c = src.charAt(j)
      if (c === "'") {
        j = src.indexOf("'", j + 1)
        if (j < 0) break
      } else if (c === '"') {
        while (++j < src.length && src.charAt(j) !== '"') if (src.charAt(j) === esc) j++
      } else if (c === '(') depth++
      else if (c === ')' && --depth === 0) return [src.slice(from, j), j]
    }
    return [src.slice(from), src.length]
  }
  const sub = (body: string) => {
    cmd.subs.push(body)
    add(SUB)
  }

  for (let i = 0; i < src.length; i++) {
    const c = src.charAt(i)
    const n = src.charAt(i + 1)

    if (c === esc && i + 1 < src.length) {
      if (n === '\n') i++ // line continuation
      else add(src.charAt(++i), '\u0000')
    } else if (shell === 'pwsh' && c === '@' && (n === "'" || n === '"') && /^\r?\n/.test(src.slice(i + 2))) {
      const close = src.indexOf(`\n${n}@`, i + 2)
      const end = close < 0 ? src.length : close
      const body = src.slice(i + 2, end)
      add(body, n === '"' ? body : '')
      i = end + 2
    } else if (c === "'") {
      let body = ''
      for (i++; i < src.length; i++) {
        if (src.charAt(i) === "'" && shell === 'pwsh' && src.charAt(i + 1) === "'") body += src.charAt(++i)
        else if (src.charAt(i) === "'") break
        else body += src.charAt(i)
      }
      add(body, '')
    } else if (c === '"') {
      word ??= { text: '', live: '' }
      for (i++; i < src.length && src.charAt(i) !== '"'; i++) {
        if (src.charAt(i) === esc && i + 1 < src.length) add(src.charAt(++i), '\u0000')
        else if (src.charAt(i) === '$' && src.charAt(i + 1) === '(') {
          const [body, end] = balanced(i + 2)
          sub(body)
          i = end
        } else add(src.charAt(i))
      }
    } else if (c === '$' && n === '(') {
      const [body, end] = balanced(i + 2)
      sub(body)
      i = end
    } else if (c === '`' && shell === 'bash') {
      let end = i + 1
      while (end < src.length && src.charAt(end) !== '`') end += src.charAt(end) === '\\' ? 2 : 1
      sub(src.slice(i + 1, end))
      i = end
    } else if (c === ' ' || c === '\t' || c === '\r') {
      endWord()
    } else if (c === '\n') {
      endPipe()
      for (const hd of heredocs.splice(0)) {
        // Skip the heredoc's body: it is input text, never commands.
        while (i < src.length) {
          const next = src.indexOf('\n', i + 1)
          const line = src.slice(i + 1, next < 0 ? src.length : next).replace(/\r$/, '')
          i = next < 0 ? src.length : next
          if ((hd.strip ? line.replace(/^\t+/, '') : line) === hd.delim) break
        }
      }
    } else if (c === ';' || (shell === 'bash' && (c === '(' || c === ')'))) {
      endPipe()
    } else if (c === '|') {
      if (n === '|') {
        i++
        endPipe()
      } else endCmd()
    } else if (c === '&' && n === '&') {
      i++
      endPipe()
    } else if (c === '&' && n === '>') {
      endWord()
      i += src.charAt(i + 2) === '>' ? 2 : 1
      redir = 'out'
    } else if (c === '&' && shell === 'bash') {
      endPipe()
    } else if (c === '>' || c === '<') {
      const fd = word?.text
      const isFd = word !== null && /^\d$/.test(fd ?? '') && word.live === fd
      if (isFd) word = null
      else endWord()
      if (c === '<' && n === '<' && src.charAt(i + 2) === '<') {
        i += 2
        redir = 'skip' // here-string: its word is input
      } else if (c === '<' && n === '<') {
        i++
        const strip = src.charAt(i + 1) === '-'
        if (strip) i++
        const m = /^\s*(['"]?)([^\s'";|&<>()]+)\1/.exec(src.slice(i + 1))
        if (m) {
          heredocs.push({ delim: m[2] ?? '', strip })
          i += m[0].length
        }
      } else if (c === '<') {
        redir = 'in'
      } else {
        if (n === '>' || n === '|') i++
        if (src.charAt(i + 1) === '&') {
          const m = /^&(\d|-)/.exec(src.slice(i + 1))
          if (m) {
            i += m[0].length // >&2 and 2>&1 still reach the conversation
            continue
          }
        }
        redir = isFd && fd !== '1' ? 'skip' : 'out'
      }
    } else {
      add(c)
    }
  }
  endPipe()
  return pipelines
}

// ---------------------------------------------------------------- what is secret

const SECRET_NAME =
  /(?:^|_)(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PASS|PASSPHRASE|CREDENTIALS?|PRIVATE|APIKEY|PAT|DSN)(?:_|$)|_CONNECTION_STRING$/i
const PLAIN_SUFFIX = /_(?:ID|PATH|FILE|DIR|NAME|ARN|REGION|URL|HOST|PORT|USER|USERNAME|TYPE|ALGORITHM)$/i

export function isSecretName(name: string): boolean {
  return /^DATABASE_URL$/i.test(name) || (SECRET_NAME.test(name) && !PLAIN_SUFFIX.test(name))
}

const EXAMPLE_ENV = /\.(?:example|sample|template|dist|defaults|schema|tpl)$/

export function isSecretFile(path: string): boolean {
  const p = path.replace(/\\/g, '/').replace(/^\(+|\)+$/g, '').toLowerCase()
  const base = p.slice(p.lastIndexOf('/') + 1)
  if (/^\.env(?:\..+)?$|^\.envrc$|\.env$/.test(base)) return !EXAMPLE_ENV.test(base)
  if (/^(?:[._]netrc|\.npmrc|\.pypirc|\.git-credentials|\.pgpass|\.dev\.vars|credentials|credentials\.json|secrets?\.(?:json|ya?ml|toml))$/.test(base))
    return true
  if (/^id_(?:rsa|dsa|ecdsa|ed25519)(?:_sk)?$/.test(base)) return true
  if (/\.(?:key|p12|pfx|jks|keystore)$/.test(base)) return true
  if (/\.pem$/.test(base)) return !/cert|chain|ca|bundle|pub/.test(base) // certificates are public
  return /(?:^|\/)\.(?:docker\/config\.json|kube\/config)$/.test(p)
}

// Secret-named variables a word expands: $X, ${X}, $env:X, ${env:X}, [Environment]::GetEnvironmentVariable('X').
function secretVars(w: Word): string[] {
  const names = [...w.live.matchAll(/\$\{?(?:env:)?([A-Za-z_]\w*)/gi)].map(m => m[1] ?? '')
  if (/\[(?:System\.)?Environment\]::GetEnvironmentVariable\(/i.test(w.live))
    names.push(...[...w.text.matchAll(/GetEnvironmentVariable\(\s*([A-Za-z_]\w*)/gi)].map(m => m[1] ?? ''))
  return names.filter(isSecretName)
}

// ---------------------------------------------------------------- what prints

const name = (w = '') =>
  w
    .replace(/^\(+|\)+$/g, '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.(?:exe|cmd|bat|ps1)$/i, '')
    .toLowerCase()

const has = (a: string[], ...xs: string[]) => xs.every(x => a.includes(x))

// Commands whose whole job is to print a secret, by command name.
const RULES: Record<string, [(a: string[]) => boolean, string][]> = {
  aws: [
    [a => has(a, 'secretsmanager') && (has(a, 'get-secret-value') || has(a, 'batch-get-secret-value')), 'a Secrets Manager secret value'],
    [a => has(a, 'ssm', '--with-decryption') && a.some(x => /^get-parameters?(?:-by-path)?$/.test(x)), 'a decrypted SSM parameter'],
    [a => has(a, 'configure') && (has(a, 'export-credentials') || (has(a, 'get') && a.some(x => /secret|token/i.test(x)))), 'AWS credentials'],
    [a => has(a, 'sts') && a.some(x => /^(?:get-session-token|get-federation-token|assume-role(?:-with-[a-z-]+)?)$/.test(x)), 'temporary AWS credentials'],
    [a => has(a, 'ecr', 'get-login-password'), 'a registry password'],
  ],
  gh: [[a => has(a, 'auth') && (has(a, 'token') || (has(a, 'status') && (has(a, '-t') || has(a, '--show-token')))), 'a GitHub token']],
  gcloud: [
    [a => (has(a, 'auth') && a.some(x => /^print-(?:access|identity)-token$/.test(x))) || has(a, 'secrets', 'versions', 'access'), 'a Google Cloud token or secret'],
  ],
  az: [[a => has(a, 'account', 'get-access-token') || has(a, 'keyvault', 'secret', 'show'), 'an Azure token or Key Vault secret']],
  security: [[a => a.some(x => /^find-(?:generic|internet)-password$/.test(x)) && (has(a, '-w') || has(a, '-g')), 'a keychain password']],
  kubectl: [[a => has(a, 'get') && a.some(x => /^secrets?(?:\/|$)/.test(x)) && /(?:^| )(?:-o ?|--output[= ])(?!name\b|wide\b)\S/.test(a.join(' ')), 'a Kubernetes secret']],
  vault: [[a => has(a, 'kv', 'get') || a[0] === 'read', 'a Vault secret']],
  op: [[a => a[0] === 'read' || (has(a, 'item', 'get', '--reveal')), 'a 1Password secret']],
  doppler: [
    [a => a[0] === 'secrets' && !has(a, '--only-names') && (a.length === 1 || a[1] === 'get' || (a[1] === 'download' && has(a, '--no-file'))), 'Doppler secrets'],
  ],
  heroku: [[a => a[0] === 'config' || a[0] === 'config:get', 'Heroku config vars']],
  pass: [[a => a[0] === 'show' || (a.length === 1 && !a[0]?.startsWith('-')), 'a password store entry']],
}
RULES.oc = RULES.kubectl ?? []
RULES.gopass = RULES.pass ?? []

const READERS = new Set(
  'cat tac nl head tail less more bat batcat strings xxd od hexdump base64 grep egrep fgrep rg ag jq yq findstr get-content gc select-string sls'.split(' '),
)
const PATTERN_FIRST = new Set('grep egrep fgrep rg ag jq yq findstr select-string sls'.split(' '))
const PRINTERS = new Set('echo printf print write-output write-host write-information write out-host'.split(' '))
// Commands that pass what they read on to their own output.
const FILTERS = new Set(
  [...READERS, ...PRINTERS, 'cut', 'sed', 'awk', 'sort', 'uniq', 'tr', 'tee', 'column', 'fold', 'rev', 'fmt', 'xargs'].concat(
    'select-object select where-object where foreach-object % format-list fl format-table ft out-string convertfrom-json convertto-json sort-object get-unique'.split(' '),
  ),
)
const WRAPPERS = new Set(['sudo', 'command', 'builtin', 'exec', 'time', 'nohup', 'nice', '&', '{', '!', 'call'])
const ENV_DRIVE = /^env:[\\/]?([A-Za-z_]\w*|\*)?$/i
const ASSIGN = /^[A-Za-z_]\w*=/

// What one simple command prints, before its pipeline decides whether that reaches the conversation.
function sources(cmd: Cmd, shell: Shell, depth: number): string[] {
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
      if (!ws.length) return ['the whole environment']
    } else break
  }
  const head = ws[0]
  if (!head) return []

  const n = name(head.text)
  const args = ws.slice(1).map(w => w.text)
  const found: string[] = []
  const nested = (script: string, sh: Shell) => found.push(...findSecretPrints(script, sh, depth + 1))

  // A bare $TOKEN or "$env:TOKEN" as the command prints it (pwsh) or puts it in an error (bash).
  for (const v of secretVars(head)) found.push(`the value of ${v}`)

  if (/^(?:ba|z|da|k)?sh$/.test(n)) {
    const at = args.findIndex(a => /^-[a-z]*c$/.test(a))
    const script = args[at + 1]
    if (at >= 0 && script !== undefined) nested(script, 'bash')
  } else if (n === 'pwsh' || n === 'powershell') {
    const at = args.findIndex(a => /^-c(?:o(?:m(?:m(?:a(?:n(?:d)?)?)?)?)?)?$/i.test(a))
    if (at >= 0) nested(args.slice(at + 1).join(' '), 'pwsh')
  } else if (n === 'cmd') {
    const at = args.findIndex(a => /^\/[ck]$/i.test(a))
    if (at >= 0) nested(args.slice(at + 1).join(' '), 'pwsh')
  } else if (n === 'eval') {
    nested(args.join(' '), shell)
  }

  for (const [test, kind] of RULES[n] ?? []) if (test(args)) found.push(kind)

  if (READERS.has(n) || (shell === 'pwsh' && n === 'type')) {
    const files = args.filter(a => !a.startsWith('-'))
    // grep, rg, jq and the like take a pattern or filter first.
    if (PATTERN_FIRST.has(n)) files.shift()
    for (const a of files) if (isSecretFile(a)) found.push(`the file ${a.replace(/^.*[\\/]/, '')}`)
  }

  if (n === 'printenv') {
    const names = args.filter(a => !a.startsWith('-'))
    if (!names.length) found.push('the whole environment')
    for (const v of names.filter(isSecretName)) found.push(`the value of ${v}`)
  }
  if (n === 'env' && !args.length) found.push('the whole environment')
  if (shell === 'bash') {
    if ((n === 'export' && args.every(a => a === '-p')) || (n === 'set' && !args.length)) found.push('the whole environment')
    if ((n === 'declare' || n === 'typeset') && args.length && args.every(a => /^-[a-z]*[xp]/.test(a))) found.push('the whole environment')
  }
  if (shell === 'pwsh' && /^(?:get-childitem|gci|ls|dir|get-item|gi|get-content|gc|cat|type)$/.test(n))
    for (const a of args) {
      const m = ENV_DRIVE.exec(a)
      if (m && (!m[1] || m[1] === '*')) found.push('the whole environment')
      else if (m?.[1] && isSecretName(m[1])) found.push(`the value of ${m[1]}`)
    }

  if (PRINTERS.has(n)) {
    for (const w of ws.slice(1)) for (const v of secretVars(w)) found.push(`the value of ${v}`)
    // `echo $(gh auth token)` prints what the substitution captured.
    for (const s of cmd.subs) found.push(...findSecretPrints(s, shell, depth + 1))
  }
  return found
}

function pipelineFindings(pipe: Pipeline, shell: Shell, depth: number): string[] {
  return pipe.flatMap((cmd, i) => {
    const found = sources(cmd, shell, depth)
    if (!found.length || cmd.toFile) return []
    // Piped into a consumer (docker login --password-stdin, a file, wc), it never reaches the output.
    const rest = pipe.slice(i + 1)
    return rest.every(c => FILTERS.has(name(c.words[0]?.text)) && !c.toFile) ? found : []
  })
}

export function findSecretPrints(command: string, shell: Shell = 'bash', depth = 0): string[] {
  if (depth > 4) return []
  return [...new Set(parse(command, shell).flatMap(p => pipelineFindings(p, shell, depth)))]
}
