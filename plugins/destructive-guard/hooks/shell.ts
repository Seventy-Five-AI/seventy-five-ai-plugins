// Splits a shell command into pipelines and simple commands the way the shell
// would, so a destructive command quoted inside `echo "..."`, a commit message
// or a heredoc is text, not a command. Same approach as the secret-safe mod,
// plus each command keeps the heredoc and here-string text fed to its stdin
// (`psql <<SQL ... SQL` runs that SQL).

export type Shell = 'bash' | 'pwsh'

// live: the parts the shell expands ($VAR, $(...)); single-quoted text is left out.
export type Word = { text: string; live: string }
export type Cmd = { words: Word[]; subs: string[]; stdin: string[] }
export type Pipeline = Cmd[]

const SUB = '\u0001' // stands in for a $(...) inside a word

export function parse(src: string, shell: Shell): Pipeline[] {
  const pipelines: Pipeline[] = []
  let pipe: Cmd[] = []
  let cmd: Cmd = { words: [], subs: [], stdin: [] }
  let word: Word | null = null
  let redir: 'out' | 'in' | 'herestring' | null = null
  const heredocs: { delim: string; strip: boolean; target: Cmd }[] = []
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
    if (redir === 'herestring') cmd.stdin.push(w.text)
    else if (redir !== 'out') cmd.words.push(w) // `psql < x.sql` keeps x.sql as a word; harmless
    redir = null
  }
  const endCmd = () => {
    endWord()
    if (cmd.words.length || cmd.subs.length || cmd.stdin.length) pipe.push(cmd)
    cmd = { words: [], subs: [], stdin: [] }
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
        // The heredoc's body is input to the command that opened it, never commands.
        const lines: string[] = []
        while (i < src.length) {
          const next = src.indexOf('\n', i + 1)
          const line = src.slice(i + 1, next < 0 ? src.length : next).replace(/\r$/, '')
          i = next < 0 ? src.length : next
          if ((hd.strip ? line.replace(/^\t+/, '') : line) === hd.delim) break
          lines.push(line)
        }
        hd.target.stdin.push(lines.join('\n'))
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
        redir = 'herestring'
      } else if (c === '<' && n === '<') {
        i++
        const strip = src.charAt(i + 1) === '-'
        if (strip) i++
        const m = /^\s*(['"]?)([^\s'";|&<>()]+)\1/.exec(src.slice(i + 1))
        if (m) {
          heredocs.push({ delim: m[2] ?? '', strip, target: cmd })
          i += m[0].length
        }
      } else if (c === '<') {
        redir = 'in'
      } else {
        if (n === '>' || n === '|') i++
        if (src.charAt(i + 1) === '&') {
          const m = /^&(\d|-)/.exec(src.slice(i + 1))
          if (m) {
            i += m[0].length
            continue
          }
        }
        redir = 'out'
      }
    } else {
      add(c)
    }
  }
  endPipe()
  return pipelines
}

// The bare command name: no directory, no .exe/.cmd suffix, lowercased.
export const name = (w = '') =>
  w
    .replace(/^\(+|\)+$/g, '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.(?:exe|cmd|bat|ps1)$/i, '')
    .toLowerCase()
