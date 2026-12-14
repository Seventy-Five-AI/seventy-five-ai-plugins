import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Status, Summary } from '../types'

const summaryAtom = atom({ plugin: 'work-loop', key: 'summary' } as const, null)

const STATUSES: readonly Status[] = ['todo', 'doing', 'pr-open', 'done', 'blocked']
const DEFAULT_STALL_MINUTES = 30
const MAX_IDS = 3

type Item = { id?: unknown; status?: unknown; updatedAt?: unknown }
type File = { loop?: { name?: unknown; maxActive?: unknown; stallMinutes?: unknown }; items?: unknown }

// The state file as the band shows it. Throws on a file that is not a loop's state.
export function summarise(text: string, now: number): Summary {
  const file = JSON.parse(text) as File
  if (!file || !Array.isArray(file.items)) throw new Error('no items array')
  const stallMs = (Number(file.loop?.stallMinutes) || DEFAULT_STALL_MINUTES) * 60_000
  const counts = { todo: 0, doing: 0, 'pr-open': 0, done: 0, blocked: 0 }
  const blocked: string[] = []
  const stalled: string[] = []
  for (const item of file.items as Item[]) {
    const status = item?.status as Status
    if (!STATUSES.includes(status)) continue
    counts[status] += 1
    const id = String(item.id ?? '?')
    if (status === 'blocked') blocked.push(id)
    if (status === 'doing') {
      const at = Date.parse(String(item.updatedAt))
      // No timestamp at all is as good as a stale one: nobody has reported in.
      if (!(now - at <= stallMs)) stalled.push(id)
    }
  }
  const maxActive = Number(file.loop?.maxActive)
  return {
    name: typeof file.loop?.name === 'string' ? file.loop.name : '',
    counts,
    ...(maxActive > 0 ? { maxActive } : {}),
    blocked,
    stalled,
  }
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

async function refresh($: EngineInterface, path: string) {
  // A file that is missing or cannot be read means no loop.
  const text = await $.fs.read(path).catch(() => null)
  let next: Summary | null = null
  if (text !== null) {
    try {
      next = summarise(text, await $.clock.now())
    } catch {
      // Most likely mid-write by a builder: keep what the band showed last.
      return
    }
  }
  if (!sameJson(next, await read($, summaryAtom))) await update($, summaryAtom, () => next)
}

const ids = (list: string[]) =>
  list.slice(0, MAX_IDS).join(', ') + (list.length > MAX_IDS ? ` +${list.length - MAX_IDS}` : '')

export const register: Register = (on, options) => {
  const path = String(options.stateFile ?? '').trim()
  if (!path) return
  const everyMs = Math.max(5, Number(options.refreshSeconds) || 20) * 1000

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    $.clock.every(everyMs, () => void refresh($, path))
    $.clock.after(0, () => void refresh($, path))
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (!e.agentId) await refresh($, path)
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const s = await read($, summaryAtom)
    if (e.props.hasSurvey || !s) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const c = s.counts
    const total = STATUSES.reduce((n, k) => n + c[k], 0)
    const label = <Text key="label" color="cyan">{s.name ? `loop ${s.name} ` : 'loop '}</Text>

    if (total && c.done === total) {
      return <Box><Text dimColor wrap="truncate-end">{label}all {total} done</Text></Box>
    }

    const parts = [
      `${c.doing}${s.maxActive ? `/${s.maxActive}` : ''} active`,
      c['pr-open'] ? `${c['pr-open']} pr-open` : '',
      c.todo ? `${c.todo} todo` : '',
      c.done ? `${c.done} done` : '',
    ].filter(Boolean).join(' · ')

    return (
      <Box>
        <Text wrap="truncate-end">
          {label}
          {parts}
          {s.blocked.length ? <Text key="blocked" color="red">{` · ${s.blocked.length} blocked: ${ids(s.blocked)}`}</Text> : null}
          {s.stalled.length ? <Text key="stalled" color="yellow">{` · ${s.stalled.length} stalled: ${ids(s.stalled)}`}</Text> : null}
        </Text>
      </Box>
    )
  })
}
