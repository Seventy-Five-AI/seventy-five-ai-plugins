import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'

const PROPS = {
  hasSurvey: false,
  isCollapsed: false,
  isWorking: false,
  maxRows: 30,
  bodyColumns: 100,
  scroll: { offset: 0, bodyRows: 29 },
  view: {},
} as const

const BAND = { plugin: 'status-band', component: 'AbovePrompt', props: PROPS } as const

const agent = (id: string, status: AgentInfo['status'], description: string): AgentInfo => ({
  id, description, status, type: 'general-purpose', kind: 'local_agent' as const, taskStatus: 'running' as const,
  label: description, startTime: 0, cwd: '/', tokenCount: 0, tokenSamples: [], hasRow: true,
})

const PRS = [
  { number: 12, title: 'Add a thing', url: 'https://github.com/acme/app/pull/12', isDraft: false,
    statusCheckRollup: [{ __typename: 'CheckRun', status: 'COMPLETED', conclusion: 'SUCCESS' }] },
  { number: 15, title: 'Fix a bug', url: 'https://github.com/acme/app/pull/15', isDraft: false,
    statusCheckRollup: [{ status: 'COMPLETED', conclusion: 'SUCCESS' }, { state: 'FAILURE' }] },
  { number: 18, title: 'WIP', url: 'https://github.com/acme/app/pull/18', isDraft: true,
    statusCheckRollup: [{ status: 'IN_PROGRESS', conclusion: '' }] },
]

function world(on: On, gh: { exitCode: number; stdout: string } | 'missing', agents: AgentInfo[]) {
  const argvs: string[][] = []
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: agents }))
  on('process.run', (_, e) => {
    argvs.push([...e.argv])
    if (gh === 'missing') throw new Error('spawn gh ENOENT')
    return { value: { ...gh, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  return argvs
}

for (const surface of ['terminal', 'desktop'] as const) {
  test(`agents and PRs with their check state (${surface})`, async ($, on) => {
    const clock = mock.clock(on)
    const argvs = world(on, { exitCode: 0, stdout: JSON.stringify(PRS) }, [
      agent('a1', 'running', 'build docs'),
      agent('a2', 'completed', 'lint'),
      agent('a3', 'failed', 'deploy'),
    ])

    await $.session.start({ cwd: '/', surface, isInteractive: true })
    await clock.advance(3_000)

    expect(argvs[0]).toEqual(['gh', 'pr', 'list', '--state', 'open', '--limit', '8',
      '--json', 'number,title,url,isDraft,statusCheckRollup', '--author', '@me'])

    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /running/ }))?.text).toContain('1 running: build docs · 1 done · 1 failed')
    expect((await ui.find({ type: 'Link', text: '#12' }))).toBeTruthy()
    expect((await ui.find({ type: 'Text', text: '✓' }))).toBeTruthy()
    expect((await ui.find({ type: 'Text', text: '✗' }))).toBeTruthy()
    expect((await ui.find({ type: 'Text', text: '●' }))).toBeTruthy()
    expect((await ui.find({ type: 'Text', text: 'draft' }))).toBeTruthy()
    await ui.unmount()
  })
}

test('gh not signed in: no PR row, and nothing at all with no agents', async ($, on) => {
  const clock = mock.clock(on)
  world(on, { exitCode: 4, stdout: '' }, [])

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(3_000)

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /PRs/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /agents/ })).toBeUndefined()
  await ui.unmount()
})

test('gh missing: agents still show', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 'missing', [agent('a1', 'running', 'scan')])

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(3_000)

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /running/ }))?.text).toContain('1 running: scan')
  expect(await ui.find({ type: 'Text', text: /PRs/ })).toBeUndefined()
  await ui.unmount()
})

test('prScope off never runs gh; all drops --author', { options: { prScope: 'off' } }, async ($, on) => {
  const clock = mock.clock(on)
  const argvs = world(on, { exitCode: 0, stdout: '[]' }, [])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(200_000)
  expect(argvs).toEqual([])
})

test('prScope all lists every open PR', { options: { prScope: 'all' } }, async ($, on) => {
  const clock = mock.clock(on)
  const argvs = world(on, { exitCode: 0, stdout: '[]' }, [])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  expect(argvs[0]).not.toContain('--author')
})

test('yields to a survey', async ($, on) => {
  const clock = mock.clock(on)
  world(on, { exitCode: 0, stdout: JSON.stringify(PRS) }, [agent('a1', 'running', 'x')])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(3_000)

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...PROPS, hasSurvey: true } })
  expect(await ui.find({ type: 'Text', text: /running/ })).toBeUndefined()
  await ui.unmount()
})

test('folds to one line above another plugin\'s row', async ($, on) => {
  const clock = mock.clock(on)
  world(on, { exitCode: 0, stdout: JSON.stringify(PRS) }, [agent('a1', 'running', 'build docs')])
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(3_000)

  const text = (words: string) => ({ type: 'Text', props: {}, children: [words] })
  const ui = await $.ui.mount({
    plugin: 'status-band', surface: 'terminal', component: 'AbovePromptList',
    props: { ...PROPS, rows: [
      { plugin: 'status-band', tree: text('agents 1 running: build docs') },
      { plugin: 'open-choices', tree: text('Which way?') },
    ] },
  } as never)
  const row = await ui.find({ type: 'Text', text: /running/ })
  expect(row?.text).toContain('1 running')
  expect(row?.text).not.toContain('build docs')
  expect(await ui.find({ type: 'Text', text: ' | ' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Which way?' })).toBeTruthy()
  await ui.unmount()
})

test('alone in the band, the list is left as it is', async ($, on) => {
  world(on, { exitCode: 0, stdout: '[]' }, [])
  const ui = await $.ui.mount({
    plugin: 'status-band', surface: 'terminal', component: 'AbovePromptList',
    props: { ...PROPS, rows: [{ plugin: 'status-band', tree: { type: 'Text', props: {}, children: ['agents 1 running: build docs'] } }] },
  } as never)
  expect((await ui.find({ type: 'Text', text: /running/ }))?.text).toContain('build docs')
  await ui.unmount()
})
