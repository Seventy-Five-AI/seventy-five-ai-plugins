import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

const SURFACES = ['terminal', 'desktop'] as const

const PANE = {
  plugin: 'open-choices',
  component: 'Pane',
  requestId: 'open-choices',
  props: { title: 'Decisions', isFocused: true, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

const BAND = {
  plugin: 'open-choices',
  surface: 'terminal',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 30, bodyColumns: 80, scroll: { offset: 0, bodyRows: 29 }, view: {} },
} as const

const reply = (json: string) => `Which way?\n\n\`\`\`choices\n${json}\n\`\`\`\n`
const end = (answer: string, agentId?: string) => ({ answer, durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' as const, ...(agentId ? { agentId } : {}) })
const typed = (text: string) => ({ text, wait: false, origin: { kind: 'composer' as const } })

const CACHE = '{"q":"Which cache should we use?","options":["Redis","Postgres"],"recommended":1}'
const REGION = '{"q":"Which region should it deploy to?","options":["us-east-2","eu-west-1"]}'

type UiPanes = { id: string; title: string; isShown: boolean; isFocused: boolean; isPlaced: boolean }[]

// The engine beneath: replies end, prompts enter (recorded), panes open, and `panes()` lists what is placed.
function engine(on: Parameters<TestBody>[1], panes: () => UiPanes = () => []) {
  const sent: { text: string; context?: readonly string[] }[] = []
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => {
    sent.push({ text: e.text, context: e.context })
    return { text: e.text }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: panes() }))
  return sent
}

test('decisions persist across replies, deduped by question, newest wording wins', async ($, on) => {
  engine(on)
  await $.turn.complete(end(reply(`{"questions":[${CACHE}]}`)))
  await $.turn.complete(end('Done with that step, no questions.'))
  await $.turn.complete(end(reply(`[${REGION}, {"q":"Which cache should we use","options":["Redis","Valkey"]}]`)))

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /2 open/ }))?.text).toContain('2 open')
    expect(await ui.find({ type: 'Button', key: 'q0-o1' })).toBeDefined()
    expect((await ui.find({ type: 'Button', key: 'q0-o1' }))?.text).toContain('Valkey')
    expect(await ui.find({ type: 'Button', key: 'q2' })).toBeUndefined()
    await ui.unmount()
  }
})

test('a pick is a draft; send submits the drafted answers once and moves them to Decided', async ($, on) => {
  const sent = engine(on)
  await $.turn.complete(end(reply(`[${CACHE}, ${REGION}]`)))
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ type: 'Button', key: 'q0-o1' }))?.text).toContain('Postgres ★')
  await ui.press({ key: 'q0-o0' })
  expect(sent).toEqual([])
  // The draft moved the focus to the next open card; typing there drafts own text.
  await ui.input({ key: 'q1-own', text: 'ap-south-1' })
  expect(sent).toEqual([])
  await ui.press({ key: 'send' })
  expect(sent.map(s => s.text)).toEqual(['Which cache should we use?\n→ Redis\n\nWhich region should it deploy to?\n→ ap-south-1'])
  expect(await ui.find({ type: 'Button', key: 'send' })).toBeUndefined()

  await ui.press({ key: 'decided' })
  expect((await ui.find({ type: 'Text', text: /Redis/ }))?.text).toContain('picked in the pane')
  expect((await ui.find({ type: 'Text', text: /ap-south-1/ }))?.text).toContain('typed in the pane')
  await ui.unmount()
})

test('only drafted decisions are sent; the rest stay open', async ($, on) => {
  const sent = engine(on)
  await $.turn.complete(end(reply(`[${CACHE}, ${REGION}]`)))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'q0-o1' })
  await ui.press({ key: 'send' })
  expect(sent.map(s => s.text)).toEqual(['Which cache should we use?\n→ Postgres'])
  expect((await ui.find({ type: 'Text', text: /1 open/ }))?.text).toContain('1 open')
  expect((await ui.find({ type: 'Button', key: 'q0-o0' }))?.text).toContain('us-east-2')
  await ui.unmount()
})

test('a typed message that plainly answers settles those decisions as answered in chat', async ($, on) => {
  const sent = engine(on)
  await $.turn.complete(end(reply(`[${CACHE}, ${REGION}]`)))

  await $.prompt.submit(typed("Let's go with Postgres. Use option 2 for the region."))
  expect(sent[0]?.context?.[0]).toContain('"Which cache should we use?" → Postgres')
  expect(sent[0]?.context?.[0]).toContain('"Which region should it deploy to?" → eu-west-1')

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /No open decisions/ }))).toBeDefined()
  await ui.press({ key: 'decided' })
  expect((await ui.find({ type: 'Text', text: /Postgres/ }))?.text).toContain('answered in chat')
  await ui.unmount()
})

test('a typed message that only mentions, negates or asks about an option settles nothing', async ($, on) => {
  const sent = engine(on)
  await $.turn.complete(end(reply(`[${CACHE}, ${REGION}]`)))

  for (const text of ['The Redis logs are noisy today and slow', 'Would Redis be faster here?', 'Not Redis.', 'Ship the docs first.']) {
    await $.prompt.submit(typed(text))
  }
  // Each still tells Claude what is open, and marks nothing answered.
  expect(sent.every(s => s.context?.[0]?.startsWith("Still open in the user's Decisions pane"))).toBe(true)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /2 open/ }))?.text).toContain('2 open')
  await ui.unmount()
})

test('the only open decision takes a bare digit or "recommended"', async ($, on) => {
  engine(on)
  await $.turn.complete(end(reply(`[${CACHE}]`)))
  await $.prompt.submit(typed('2'))
  await $.turn.complete(end(reply(`[${REGION.replace('"]}', '"],"recommended":0}')}]`)))
  await $.prompt.submit(typed('Go with your recommendation.'))

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'decided' })
  expect((await ui.find({ type: 'Text', text: /Postgres/ }))?.text).toContain('answered in chat')
  expect((await ui.find({ type: 'Text', text: /us-east-2/ }))?.text).toContain('answered in chat')
  await ui.unmount()
})

test("Claude's block resolves and drops open decisions, with or without new questions", async ($, on) => {
  engine(on)
  await $.turn.complete(end(reply(`[${CACHE}, ${REGION}]`)))
  await $.turn.complete(end(reply('{"resolved":[{"q":"which cache should we use","answer":"Redis, per the user"}],"dropped":["Which region should it deploy to?"]}')))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /No open decisions/ })).toBeDefined()
  await ui.press({ key: 'decided' })
  expect((await ui.find({ type: 'Text', text: /Redis, per the user/ }))?.text).toContain('resolved by Claude')
  expect((await ui.find({ type: 'Text', text: /region/ }))?.text).toContain('dropped by Claude')
  await ui.press({ key: 'clear' })
  expect(await ui.find({ type: 'Button', key: 'decided' })).toBeUndefined()
  await ui.unmount()
})

test("a background agent's reply never adds, duplicates or reopens decisions", async ($, on) => {
  const sent = engine(on)
  await $.turn.complete(end(reply(`[${CACHE}]`)))
  await $.turn.complete(end(reply(`[${REGION}]`), 'agent-1'))
  await $.prompt.submit(typed('Postgres'))
  // The main loop's reply to a task notification repeats the settled question.
  await $.turn.complete(end(reply(`[${CACHE}]`)))

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /No open decisions/ })).toBeDefined()
  await ui.unmount()
  expect(sent).toHaveLength(1)
})

test('malformed blocks are ignored and leave open decisions alone', async ($, on) => {
  engine(on)
  await $.turn.complete(end(reply(`[${CACHE}]`)))
  for (const bad of ['{not json', '{"questions":"x"}', '[{"q":"","options":[]}]', '{"resolved":[{"q":"Which cache should we use?"}]}', '42']) {
    await $.turn.complete(end(reply(bad)))
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /1 open/ }))?.text).toContain('1 open')
  await ui.unmount()
})

test('the band points at the pane only while it is not on screen', async ($, on) => {
  const placed = { value: false }
  engine(on, () => (placed.value ? [{ id: 'open-choices', title: 'Decisions', isShown: true, isFocused: false, isPlaced: true }] : []))
  await $.turn.complete(end(reply(`[${CACHE}, ${REGION}]`)))

  let ui = await $.ui.mount(BAND)
  expect((await ui.find({ type: 'Text', text: /open decisions/ }))?.text).toBe('2 open decisions')
  expect(await ui.find({ type: 'Button', key: 'show' })).toBeDefined()
  await ui.unmount()

  placed.value = true
  ui = await $.ui.mount(BAND)
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('the neutral palette drops the brand', { options: { palette: 'neutral' } }, async ($, on) => {
  engine(on)
  await $.turn.complete(end(reply(`[${CACHE}]`)))

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /SEVENTY-FIVE/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /DECISIONS/ })).toBeDefined()
  await ui.unmount()
})
