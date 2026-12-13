import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'open-choices',
  surface: 'terminal',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 30,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 29 },
  },
} as const

const reply = (json: string) => `Which way?\n\n\`\`\`choices\n${json}\n\`\`\`\n`

const end = (answer: string) => ({ answer, durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' as const })

test('one question: a pick is a draft until it is sent', async ($, on) => {
  const sent: string[] = []
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text }
  })

  await $.turn.complete(end(reply('{"questions":[{"q":"Cache?","options":["Redis","Postgres"],"recommended":1}]}')))
  const ui = await $.ui.mount(BAND)

  expect((await ui.find({ type: 'Button', key: 'q0-o1' }))?.text).toContain('Postgres ★ recommended')
  await ui.press({ key: 'q0-o0' })
  expect(sent).toEqual([])
  await ui.press({ key: 'send' })
  expect(sent).toEqual(['Redis'])
  await ui.unmount()
})

test('two questions: answers collect, then go together; own text counts', async ($, on) => {
  const sent: string[] = []
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text }
  })

  await $.turn.complete(end(reply('[{"q":"Cache?","options":["Redis","Postgres"]},{"q":"Region?","options":["us-east-2"]}]')))
  const ui = await $.ui.mount(BAND)

  await ui.press({ key: 'q0-o0' })
  expect(sent).toEqual([])
  await ui.input({ key: 'q1-own', text: 'eu-west-1' })
  expect(sent).toEqual([])
  await ui.press({ key: 'send' })
  expect(sent).toEqual(['Cache?\n→ Redis\n\nRegion?\n→ eu-west-1'])
  await ui.unmount()
})

test('an answer can be changed before sending', async ($, on) => {
  const sent: string[] = []
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text }
  })

  await $.turn.complete(end(reply('[{"q":"Cache?","options":["Redis","Postgres"]},{"q":"Region?","options":["us-east-2","eu-west-1"]}]')))
  const ui = await $.ui.mount(BAND)

  await ui.press({ key: 'q0-o0' })
  await ui.press({ key: 'q1-o0' })
  expect(await ui.find({ type: 'Button', key: 'send' })).toBeDefined()
  await ui.press({ key: 'q0-change' })
  await ui.press({ key: 'q0-o1' })
  await ui.press({ key: 'q1-change' })
  await ui.press({ key: 'q1-o1' })
  await ui.press({ key: 'send' })
  expect(sent).toEqual(['Cache?\n→ Postgres\n\nRegion?\n→ eu-west-1'])
  await ui.unmount()
})

test('a reply with no block, or a broken one, shows nothing', async ($, on) => {
  on('turn.complete', () => ({ text: '' }))

  for (const answer of ['All done.', reply('{not json')]) {
    await $.turn.complete(end(answer))
    const ui = await $.ui.mount(BAND)
    expect(await ui.find({ type: 'Button' })).toBeUndefined()
    await ui.unmount()
  }
})
