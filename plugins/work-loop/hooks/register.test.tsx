import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { summarise } from './register'

const PROPS = {
  hasSurvey: false,
  isCollapsed: false,
  isWorking: false,
  maxRows: 30,
  bodyColumns: 120,
  scroll: { offset: 0, bodyRows: 29 },
  view: {},
} as const

const BAND = { plugin: 'work-loop', component: 'AbovePrompt', props: PROPS } as const

const NOW = Date.parse('2030-01-15T12:00:00Z')
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString()

// The same shape the skill writes (skills/work-loop/SKILL.md, "State file").
const STATE = {
  loop: { name: 'docs-refresh', maxActive: 2, stallMinutes: 30, cadence: '3,13,23,33,43,53 * * * *', brief: '.claude/work-loop/brief.md' },
  items: [
    { id: 'api-guide', title: 'Rewrite the API guide', status: 'doing', updatedAt: minutesAgo(5), notes: '' },
    { id: 'cli-guide', title: 'Rewrite the CLI guide', status: 'doing', updatedAt: minutesAgo(45), notes: 'outline done' },
    { id: 'faq', title: 'Refresh the FAQ', status: 'pr-open', updatedAt: minutesAgo(60), pr: 'https://example.test/pr/7' },
    { id: 'glossary', title: 'Add a glossary', status: 'blocked', updatedAt: minutesAgo(90),
      decision: { question: 'One glossary or one per guide?', options: ['one', 'per guide'], recommendation: 'one' } },
    { id: 'index', title: 'New landing page', status: 'todo', updatedAt: minutesAgo(120) },
    { id: 'links', title: 'Fix dead links', status: 'done', updatedAt: minutesAgo(200) },
  ],
}

function world(on: On, files: Record<string, string>) {
  const reads: string[] = []
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('fs.read', (_, e) => {
    // The engine hands the hook the path resolved against the session's folder.
    const path = e.path.replace(/\\/g, '/')
    const key = Object.keys(files).find(k => path.endsWith(`/${k}`))
    reads.push(key ?? path)
    const text = key === undefined ? undefined : files[key]
    if (text === undefined) throw new Error(`read ${e.path} failed: ENOENT`)
    return { value: text }
  })
  return reads
}

test('summarise counts each status and finds blocked and stalled items', () => {
  const s = summarise(JSON.stringify(STATE), NOW)
  expect(s).toEqual({
    name: 'docs-refresh',
    counts: { todo: 1, doing: 2, 'pr-open': 1, done: 1, blocked: 1 },
    maxActive: 2,
    blocked: ['glossary'],
    stalled: ['cli-guide'],
  })
})

test('summarise: a doing item with no timestamp is stalled; unknown statuses are skipped', () => {
  const s = summarise(JSON.stringify({ items: [{ id: 'a', status: 'doing' }, { id: 'b', status: 'paused' }] }), NOW)
  expect(s.stalled).toEqual(['a'])
  expect(s.counts.doing).toBe(1)
  expect(s.name).toBe('')
  expect(s.maxActive).toBeUndefined()
})

test('summarise rejects a file without items', () => {
  expect(() => summarise('{"loop":{}}', NOW)).toThrow()
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`band shows counts, blocked and stalled (${surface})`, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    const reads = world(on, { '.claude/work-loop/state.json': JSON.stringify(STATE) })

    await $.session.start({ cwd: '/', surface, isInteractive: true })
    await clock.settle()
    expect(reads[0]).toBe('.claude/work-loop/state.json')

    const ui = await $.ui.mount({ ...BAND, surface })
    const row = await ui.find({ type: 'Text', text: /active/ })
    expect(row?.text).toContain('loop docs-refresh')
    expect(row?.text).toContain('2/2 active · 1 pr-open · 1 todo · 1 done')
    expect((await ui.find({ type: 'Text', text: /blocked/ }))?.text).toContain('1 blocked: glossary')
    expect((await ui.find({ type: 'Text', text: /stalled/ }))?.text).toContain('1 stalled: cli-guide')
    await ui.unmount()
  })
}

test('no state file: no band', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  world(on, {})
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /loop/ })).toBeUndefined()
  await ui.unmount()
})

test('a half-written file keeps the last good band; the timer picks up changes', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const files: Record<string, string> = { '.claude/work-loop/state.json': JSON.stringify(STATE) }
  world(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()

  files['.claude/work-loop/state.json'] = '{"loop":{"name":"docs-ref'
  await clock.advance(20_000)
  let ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /active/ }))?.text).toContain('2/2 active')
  await ui.unmount()

  const done = { ...STATE, items: STATE.items.map(i => ({ ...i, status: 'done' })) }
  files['.claude/work-loop/state.json'] = JSON.stringify(done)
  await clock.advance(20_000)
  ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /done/ }))?.text).toContain('loop docs-refresh all 6 done')
  await ui.unmount()
})

test('stateFile option is read; empty turns the band off', { options: { stateFile: '' } }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const reads = world(on, { '.claude/work-loop/state.json': JSON.stringify(STATE) })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(60_000)
  expect(reads).toEqual([])
})

test('a custom stateFile path is the one read', { options: { stateFile: 'ops/loop.json' } }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const reads = world(on, { 'ops/loop.json': JSON.stringify(STATE) })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  expect(reads[0]).toBe('ops/loop.json')
})

test('yields to a survey', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  world(on, { '.claude/work-loop/state.json': JSON.stringify(STATE) })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...PROPS, hasSurvey: true } })
  expect(await ui.find({ type: 'Text', text: /active/ })).toBeUndefined()
  await ui.unmount()
})
