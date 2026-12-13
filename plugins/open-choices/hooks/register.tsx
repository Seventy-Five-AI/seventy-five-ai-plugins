import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, StateDollar, UiPane } from 'claude-code'

import type { Board, Decision, How, Settled } from '../types'

const PANE = 'open-choices'
const SELF = 'open-choices'
const MAX_OPEN = 9
const MAX_DECIDED = 30
const LETTERS = 'abcdefghi'

const EMPTY: Board = { open: [], decided: [] }
const board = atom({ plugin: 'open-choices', key: 'board' } as const, EMPTY, { shape: 'board-3' })

// The look, in one place. 'seventy-five' is the Seventy-Five AI palette: Neural Violet for the
// accent, Tactical Amber for the mark and "recommended". Both are the brand's mid tones, which keep
// contrast on light and dark terminals alike. 'neutral' uses the person's theme keys alone.
const PALETTES = {
  'seventy-five': { mark: '75', brand: 'SEVENTY-FIVE AI', accent: '#8f45d6', highlight: '#c26f00' },
  neutral: { mark: '◆', brand: '', accent: 'claude', highlight: 'warning' },
} as const

const HOW: Record<How, string> = {
  picked: 'picked in the pane',
  typed: 'typed in the pane',
  chat: 'answered in chat',
  claude: 'resolved by Claude',
  dropped: 'dropped by Claude',
  skipped: 'dropped by you',
}

const INSTRUCTIONS = `When your reply leaves questions or decisions open for the user to answer, end the reply with a fenced code block whose info string is \`choices\`, holding JSON like:

\`\`\`choices
{"questions": [{"q": "Which database should the cache use?", "options": ["Redis", "Postgres", "In memory"], "recommended": 0}]}
\`\`\`

- One entry per open question, at most 4 per reply, in the order asked. Each "q" is a short question that makes sense on its own.
- 2 to 5 short, distinct options per question. "recommended" is the 0-based index of the option you recommend; leave it out if you have none.
- The user can always type their own answer, so do not add an "Other" option.
- Still ask the question in your prose: the block is drawn as cards in the user's Decisions pane, not as text.
- Open decisions stay in that pane across replies until they are settled. To reword one, repeat its exact "q"; do not list a decision again only to remind the user.
- When the user settles an open decision in their own words, or the work settles it, add "resolved": [{"q": "<the open question, verbatim>", "answer": "<what was decided>"}]. When an open decision no longer matters, add "dropped": ["<the open question, verbatim>"]. A block may hold only "resolved" and/or "dropped".
- Leave the block out when nothing is open or changes, for a rhetorical question, or for a yes/no that is only a courtesy.`

type Block = { questions: Decision[]; resolved: { q: string; answer: string }[]; dropped: string[] }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const keyOf = (q: string) => norm(q)
const words = (s: string) => norm(s).split(' ').filter(Boolean)
const field = (o: unknown, k: string): unknown => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined)
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

// One choices block. 0.2.0's forms (a bare array, or { questions }) still parse.
export function parseBlock(json: string): Block | null {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return null
  }
  const root = Array.isArray(data) ? { questions: data } : data
  if (!root || typeof root !== 'object') return null
  const questions = list(field(root, 'questions'))
    .map((item): Decision | null => {
      const q = str(field(item, 'q'))
      const options = list(field(item, 'options'))
        .map(o => String(o).trim())
        .filter(Boolean)
        .slice(0, 9)
      if (!q || options.length === 0) return null
      const rec = field(item, 'recommended')
      return typeof rec === 'number' && Number.isInteger(rec) && rec >= 0 && rec < options.length ? { q, options, recommended: rec } : { q, options }
    })
    .filter((d): d is Decision => d !== null)
    .slice(0, 4)
  const resolved = list(field(root, 'resolved'))
    .map(r => ({ q: str(field(r, 'q')), answer: str(field(r, 'answer')) }))
    .filter(r => r.q && r.answer)
  const dropped = list(field(root, 'dropped'))
    .map(d => (typeof d === 'string' ? d.trim() : str(field(d, 'q'))))
    .filter(Boolean)

  return questions.length || resolved.length || dropped.length ? { questions, resolved, dropped } : null
}

// The last ```choices block of a reply, or null when there is none or it does not parse.
const lastBlock = (answer: string) => {
  const last = [...answer.matchAll(/```choices[^\n]*\n([\s\S]*?)```/g)].at(-1)
  return last?.[1] ? parseBlock(last[1]) : null
}

// The open decision a question names: the same words, else one sharing most of them.
function findOpen(open: Decision[], q: string): number {
  const k = keyOf(q)
  const exact = open.findIndex(d => keyOf(d.q) === k)
  if (exact >= 0) return exact
  const mine = new Set(words(q))
  let best = -1
  let score = 0.6
  open.forEach((d, i) => {
    const theirs = new Set(words(d.q))
    const shared = [...mine].filter(w => theirs.has(w)).length
    const jaccard = shared / (mine.size + theirs.size - shared || 1)
    if (jaccard >= score) [best, score] = [i, jaccard]
  })
  return best
}

function settle(b: Board, matches: { i: number; answer: string; how: How }[]): Board {
  if (!matches.length) return b
  const gone = new Set(matches.map(m => m.i))
  const settled: Settled[] = matches.map(m => ({ q: b.open[m.i]!.q, answer: m.answer, how: m.how }))
  return { ...b, open: b.open.filter((_, i) => !gone.has(i)), decided: [...settled, ...b.decided].slice(0, MAX_DECIDED) }
}

export function applyBlock(b: Board, block: Block): Board {
  const open = [...b.open]
  for (const next of block.questions) {
    const k = keyOf(next.q)
    // A decision already settled is not reopened by a later reply (a background agent's update, a recap).
    if (b.decided.some(d => keyOf(d.q) === k)) continue
    const at = open.findIndex(d => keyOf(d.q) === k)
    if (at < 0) {
      open.push(next)
      continue
    }
    // Newest wording wins; a draft survives when it is still an option, or was the person's own text.
    const { draft, options } = open[at]!
    const keep = draft !== undefined && (next.options.includes(draft) || !options.includes(draft))
    open[at] = keep ? { ...next, draft } : next
  }
  const after = { ...b, open: open.slice(-MAX_OPEN) }
  const matches: { i: number; answer: string; how: How }[] = []
  const claim = (q: string, answer: string, how: How) => {
    const i = findOpen(after.open, q)
    if (i >= 0 && !matches.some(m => m.i === i)) matches.push({ i, answer, how })
  }
  block.resolved.forEach(r => claim(r.q, r.answer, 'claude'))
  block.dropped.forEach(q => claim(q, 'no longer relevant', 'dropped'))

  return settle(after, matches)
}

const STOP = new Set(
  'the a an and or of to for in on at by with should we use which what how do does is are be it its this that these you your my our us i me can will would could there their them than then from into as'.split(' '),
)
// Options too generic to find inside a sentence: they count only as the whole message.
const GENERIC = new Set(['yes', 'no', 'none', 'both', 'all', 'skip', 'other', 'keep', 'ok', 'okay', 'later', 'now', 'default'])
const NEGATED = /\b(?:not|no|don t|dont|never|without|avoid|instead of|rather than|skip|except)(?: \w+){0,2} $/
// A sentence that names an option without one of these, in five words or more, is talk, not a choice.
const CUE = /\b(?:go|going|use|using|pick|picked|choose|chose|prefer|let s|lets|take|want|stick|keep|do|yes|ok|okay|sounds good|agreed|fine|option|choice|answer|decide|decided)\b/

// Whether a padded, normalized sentence says the phrase, not negated just before it.
function says(pad: string, phrase: string): boolean {
  const p = norm(phrase)
  if (p.length < 3) return false
  for (let i = pad.indexOf(` ${p} `); i >= 0; i = pad.indexOf(` ${p} `, i + 1)) {
    if (!NEGATED.test(pad.slice(0, i + 1))) return true
  }
  return false
}

// The open decisions a typed message answers, by an option's words (exact, normalized, or every
// significant word of it), "option N" or "#N", a bare digit, or "recommended". Questions in the
// message are skipped, and a match must be unambiguous: one option of the decision, and either the
// only open decision, an option no other decision has, or a sentence that also names the subject.
export function matchTyped(text: string, open: Decision[]): { i: number; answer: string }[] {
  const raws = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map(s => s.trim())
    .filter(s => s && !s.endsWith('?'))
  if (!raws.length || !open.length) return []
  const pads = raws.map(s => ` ${norm(s)} `)
  const whole = norm(raws.join(' '))
  const only = open.length === 1
  const subject = (d: Decision) => words(d.q).filter(w => w.length >= 4 && !STOP.has(w))
  const about = (pad: string, d: Decision) => subject(d).some(w => pad.includes(` ${w} `) || pad.includes(` ${w}s `))
  const choosing = (pad: string) => CUE.test(pad) || pad.trim().split(' ').length <= 4
  const optionSaid = (pad: string, o: string) => {
    const n = norm(o)
    if (n.length < 3 || GENERIC.has(n)) return false
    if (says(pad, o)) return true
    const sig = words(o).filter(w => w.length >= 3 && !STOP.has(w))
    return sig.length >= 2 && sig.every(w => says(pad, w))
  }
  const out: { i: number; answer: string }[] = []

  open.forEach((d, i) => {
    let pick: number | undefined
    if (only && /^\d$/.test(whole)) pick = Number(whole) - 1
    if (only && d.options.some(o => norm(o) === whole)) pick = d.options.findIndex(o => norm(o) === whole)
    raws.forEach((raw, s) => {
      if (pick !== undefined || !(only || about(pads[s]!, d))) return
      const n = raw.match(/\b(?:option|choice|number)\s*#?\s*(\d)\b|#(\d)\b/i)
      if (n) pick = Number(n[1] ?? n[2]) - 1
      else if (d.recommended !== undefined && /\b(?:recommended|your recommendation|your pick|as you suggest(?:ed)?)\b/i.test(raw)) pick = d.recommended
    })
    if (pick === undefined) {
      const hits = d.options.map((_, j) => j).filter(j => pads.some(p => choosing(p) && optionSaid(p, d.options[j]!)))
      if (hits.length === 1) {
        const o = d.options[hits[0]!]!
        const shared = open.some((other, k) => k !== i && other.options.some(x => norm(x) === norm(o)))
        if (only || !shared || pads.some(p => about(p, d) && optionSaid(p, o))) pick = hits[0]
      }
    }
    if (pick !== undefined && pick >= 0 && pick < d.options.length) out.push({ i, answer: d.options[pick]! })
  })

  return out
}

// Written for the conversation, so a resume brings the decisions back and /clear starts without them.
const setBoard = ($: StateDollar, change: (b: Board) => Board) => update($, board, change, { lasts: 'transcript' })

// Unasked on a narrow terminal the pane waits undrawn; the band then points at it.
async function openPane($: EngineInterface) {
  await $.ui.open({ id: PANE, title: 'Decisions' }).catch(() => undefined)
  await setBoard($, b => (b.paneClosed ? { ...b, paneClosed: false } : b))
}

export const register: Register = (on, options) => {
  const look = options.palette === 'neutral' ? PALETTES.neutral : PALETTES['seventy-five']

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await $.command.register({ name: 'decisions', description: 'Show the decisions Claude is waiting on, in a pane beside the chat' }).catch(() => undefined)
    const b = await read($, board)
    if (b.open.length && !b.paneClosed) await openPane($)

    return result
  })

  on('command.run', { command: 'decisions' }, async $ => {
    await openPane($)

    return { text: 'Decisions pane opened.' }
  })

  on('ui.close', async ($, e, next) => {
    const result = await next(e)
    if (e.id === PANE && e.origin.kind === 'person') await setBoard($, b => ({ ...b, paneClosed: true }))

    return result
  })

  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)

    return { ...result, sections: [...result.sections, { id: 'open-choices:instructions', text: INSTRUCTIONS, scope: 'session' }] }
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    // A subagent's report is not the main reply: its blocks never touch the pane.
    if (e.agentId || e.reason !== 'answer') return result
    const block = lastBlock(e.answer)
    if (!block) return result
    let added = false
    const b = await setBoard($, before => {
      const after = applyBlock(before, block)
      added = after.open.some(d => !before.open.some(o => keyOf(o.q) === keyOf(d.q)))
      return after
    })
    if (added && !b.paneClosed) await openPane($)

    return result
  })

  // The person's own message: settle what it plainly answers, and tell Claude what is still open.
  on('prompt.submit', async ($, e, next) => {
    const typed = e.origin.kind === 'composer' || e.origin.kind === 'bridge' || e.origin.kind === 'sdk'
    if (!typed || e.isMeta || e.command) return next(e)
    const before = await read($, board)
    if (!before.open.length) return next(e)
    let answered: Settled[] = []
    const b = await setBoard($, now => {
      const matches = matchTyped(e.text, now.open).map(m => ({ ...m, how: 'chat' as const }))
      answered = matches.map(m => ({ q: now.open[m.i]!.q, answer: m.answer, how: m.how }))
      return settle(now, matches)
    })
    const notes: string[] = []
    if (answered.length) notes.push(`open-choices marked these decisions as answered by this message: ${answered.map(a => `"${a.q}" → ${a.answer}`).join('; ')}.`)
    if (b.open.length) {
      notes.push(
        `Still open in the user's Decisions pane: ${b.open.map(d => `"${d.q}" (${d.options.join(' / ')})`).join('; ')}. If this message or your work settles one, list it under "resolved" (or "dropped") in a choices block.`,
      )
    }

    return next(notes.length ? { ...e, context: [...(e.context ?? []), notes.join('\n')] } : e)
  })

  // The block stays in the stored reply but is not drawn: the pane shows it.
  on('ui.render', { component: 'CodeBlock' }, ($, e, next) => {
    if (e.props.language !== 'choices') return next(e)
    const { Box, Text } = $.ui.resolve(e)

    return e.props.isClosed ? <Text dimColor>Decisions updated in the Decisions pane (/decisions)</Text> : <Box />
  })

  // A one-line pointer, only while there are open decisions and the pane is not on screen.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const b = await read($, board)
    if (e.props.hasSurvey || !b.open.length) return next(e)
    const panes = await $.ui.panes().catch((): readonly UiPane[] => [])
    if (panes.some(p => p.id === PANE && p.isPlaced)) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const n = b.open.length

    return (
      <Box flexDirection="row" columnGap={1}>
        <Text bold color={look.highlight}>
          {look.mark}
        </Text>
        <Text>
          {n} open decision{n === 1 ? '' : 's'}
        </Text>
        <Button key="show" plain hotkey="o" label="Show decisions" onPress={() => openPane($)} />
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Input, Text } = $.ui.resolve(e)
    const b = await read($, board)
    const focus = b.open.find(d => keyOf(d.q) === b.focus) ?? b.open[0]
    const drafted = b.open.filter(d => d.draft !== undefined)
    const count = b.open.length ? `${b.open.length} open${drafted.length ? ` · ${drafted.length} drafted` : ''}` : 'nothing open'

    const header = (
      <Text>
        <Text bold color={look.highlight}>
          {look.mark}
        </Text>
        {look.brand ? (
          <Text bold color={look.accent}>
            {' '}
            {look.brand}
          </Text>
        ) : null}
        <Text bold> DECISIONS</Text>
        <Text dimColor size="footnote">
          {' '}
          · {count}
        </Text>
      </Text>
    )

    // Minimized on the desktop app: what reads at a glance.
    if (e.props.placement === 'widget') {
      return (
        <Box flexDirection="column">
          {header}
          {focus ? <Text maxLines={2}>{focus.q}</Text> : null}
        </Box>
      )
    }

    const pick = (q: string, value: string) =>
      setBoard($, now => {
        const open = now.open.map(d => (keyOf(d.q) === keyOf(q) ? { ...d, draft: value } : d))
        const at = open.findIndex(d => keyOf(d.q) === keyOf(q))
        const following = [...open.slice(at + 1), ...open.slice(0, at)].find(d => d.draft === undefined)
        return { ...now, open, focus: following ? keyOf(following.q) : keyOf(q) }
      })
    const select = (q: string) => setBoard($, now => ({ ...now, focus: keyOf(q) }))
    const skip = (q: string) =>
      setBoard($, now => {
        const i = now.open.findIndex(d => keyOf(d.q) === keyOf(q))
        return i < 0 ? now : { ...settle(now, [{ i, answer: 'dropped', how: 'skipped' }]), focus: undefined }
      })
    const send = async () => {
      let taken: Decision[] = []
      let alone = false
      // Taking the drafts and settling them is one write, so a second press finds none to send.
      await setBoard($, now => {
        taken = now.open.filter(d => d.draft !== undefined)
        alone = now.open.length === 1
        const settled: Settled[] = taken.map(d => ({ q: d.q, answer: d.draft!, how: d.options.includes(d.draft!) ? 'picked' : 'typed' }))
        return taken.length ? { ...now, open: now.open.filter(d => d.draft === undefined), decided: [...settled, ...now.decided].slice(0, MAX_DECIDED), focus: undefined } : now
      })
      if (!taken.length) return
      const text = taken.length === 1 && alone ? taken[0]!.draft! : taken.map(d => `${d.q}\n→ ${d.draft}`).join('\n\n')
      // Not awaited: submit resolves only once the new turn is running, which outlasts the 10s press budget.
      void $.prompt.submit({ text, asUser: true }).catch(() => undefined)
    }

    const card = (d: Decision, i: number) => {
      const letter = LETTERS[i]!
      if (d !== focus) {
        return (
          <Button key={`q${i}`} plain hotkey={letter} label={d.draft !== undefined ? `${d.q} · drafted: ${d.draft}` : d.q} onPress={() => select(d.q)}>
            <Text dimColor={d.draft === undefined}>{d.q}</Text>
            {d.draft !== undefined ? <Text color="success"> ✓ {d.draft}</Text> : null}
          </Button>
        )
      }
      const own = d.draft !== undefined && !d.options.includes(d.draft)
      return (
        <Box key={`card${i}`} flexDirection="column" borderStyle="round" borderColor={look.accent} paddingX={1}>
          <Text>
            <Text bold color={look.accent}>
              {letter}{' '}
            </Text>
            <Text bold>{d.q}</Text>
          </Text>
          <Box flexDirection="row" flexWrap="wrap" columnGap={2}>
            {d.options.map((option, j) => {
              const chosen = d.draft === option
              return (
                <Button key={`q${i}-o${j}`} plain hotkey={String(j + 1)} label={j === d.recommended ? `${option} (recommended)` : option} onPress={() => pick(d.q, option)}>
                  <Text bold={chosen} color={chosen ? 'success' : undefined}>
                    {chosen ? '✓ ' : ''}
                    {option}
                  </Text>
                  {j === d.recommended ? <Text color={look.highlight}> ★</Text> : null}
                </Button>
              )
            })}
          </Box>
          {own ? (
            <Text color="success">
              ✓ {d.draft}
              <Text dimColor> (your answer)</Text>
            </Text>
          ) : null}
          <Input key={`q${i}-own`} placeholder="Or type your own answer" submitLabel="draft" onSubmit={value => (value.trim() ? pick(d.q, value.trim()) : undefined)} />
          <Box flexDirection="row" columnGap={2}>
            {d.recommended !== undefined ? (
              <Text dimColor size="footnote">
                <Text color={look.highlight}>★</Text> recommended
              </Text>
            ) : null}
            <Button key={`q${i}-drop`} plain dimColor hotkey="-" label="Drop" onPress={() => skip(d.q)} />
          </Box>
        </Box>
      )
    }

    return (
      <Box flexDirection="column">
        {header}
        <Box flexDirection="column" overflowY="scroll" marginTop={1} rowGap={1}>
          {b.open.length ? (
            b.open.map(card)
          ) : (
            <Text dimColor>No open decisions. When Claude leaves a question open, it lands here.</Text>
          )}
          {b.decided.length ? (
            <Box flexDirection="column">
              <Button
                key="decided"
                plain
                dimColor
                hotkey="z"
                label={`${b.showDecided ? '▾' : '▸'} Decided (${b.decided.length})`}
                onPress={() => setBoard($, now => ({ ...now, showDecided: !now.showDecided }))}
              />
              {b.showDecided
                ? b.decided.map((d, k) => (
                    <Box key={`d${k}`} paddingLeft={2}>
                      <Text dimColor>
                        {d.how === 'dropped' || d.how === 'skipped' ? `– ${d.q}` : `✓ ${d.q} → ${d.answer}`}
                        <Text italic> · {HOW[d.how]}</Text>
                      </Text>
                    </Box>
                  ))
                : null}
              {b.showDecided ? (
                <Box paddingLeft={2}>
                  <Button key="clear" plain dimColor hotkey="x" label="Clear decided" onPress={() => setBoard($, now => ({ ...now, decided: [], showDecided: false }))} />
                </Box>
              ) : null}
            </Box>
          ) : null}
        </Box>
        {drafted.length ? (
          <Box marginTop={1}>
            <Button key="send" variant="primary" hotkey="0" label={drafted.length > 1 ? `Send ${drafted.length} answers` : 'Send answer'} onPress={send} />
          </Box>
        ) : null}
        {b.open.length ? (
          <Text dimColor size="caption">
            1-9 draft · a-{LETTERS[Math.min(b.open.length, LETTERS.length) - 1]} switch · 0 send · - drop{b.decided.length ? ' · z decided' : ''}
          </Text>
        ) : null}
      </Box>
    )
  })
}
