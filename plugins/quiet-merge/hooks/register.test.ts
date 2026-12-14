// Every gh call here is answered from recorded responses; no test reaches GitHub.
import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { classify, gate, parseList } from './register'
import type { Check, Pr } from './register'

const NOW = Date.parse('2026-12-13T09:00:00Z')

const pr = (number: number, over: Partial<Pr> = {}): Pr => ({
  id: `PR_test${number}`, number, title: `Change ${number}`, isDraft: false, createdAt: '2026-12-13T08:00:00Z',
  headRefOid: `abc${number}`, mergeStateStatus: 'BLOCKED', author: { login: 'dev-a' }, autoMergeRequest: null,
  labels: { nodes: [] }, reviewThreads: { nodes: [] }, reviews: { nodes: [] }, comments: { nodes: [] },
  commits: { nodes: [{ commit: { committedDate: '2026-12-13T08:10:00Z' } }] },
  ...over,
})

const run = (name: string, conclusion: string | null, isRequired = true, status = 'COMPLETED'): Check =>
  ({ __typename: 'CheckRun', name, status, conclusion, isRequired })
const ctx = (context: string, state: string, isRequired = true): Check => ({ __typename: 'StatusContext', context, state, isRequired })

// Recorded `gh api graphql` answers for example-org/app.
const PRS = [
  pr(101),
  pr(102, { isDraft: true }),
  pr(103, { labels: { nodes: [{ name: 'hold' }] } }),
  pr(104, { author: { login: 'dev-b' } }),
  pr(105, { reviewThreads: { nodes: [{ isResolved: true }, { isResolved: false }] } }),
  pr(106, { comments: { nodes: [{ createdAt: '2026-12-13T08:45:00Z' }] } }),
  pr(107),
  pr(108),
  pr(109, { mergeStateStatus: 'CLEAN' }),
  pr(110, { autoMergeRequest: { enabledAt: '2026-12-13T08:20:00Z' } }),
  pr(111),
  pr(112, { mergeStateStatus: 'DIRTY' }),
]
const CHECKS: Record<number, Check[]> = {
  101: [run('build', 'SUCCESS'), ctx('ci/lint', 'SUCCESS'), run('optional-e2e', 'FAILURE', false)],
  107: [run('build', 'FAILURE')],
  108: [run('build', null, true, 'IN_PROGRESS'), ctx('ci/lint', 'PENDING')],
  109: [run('build', 'SUCCESS')],
  111: [run('build', 'SKIPPED')],
  113: [run('build', 'SUCCESS')],
  114: [run('build', 'FAILURE')],
}
const listBody = (nodes: Pr[]) => JSON.stringify({ data: { viewer: { login: 'dev-a' }, repository: { pullRequests: { nodes } } } })
const checksBody = (n: number) => JSON.stringify({ data: { repository: { pullRequest: { commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: CHECKS[n] ?? [] } } } }] } } } } })

type Answer = { exitCode: number; stdout: string; stderr?: string }

function github(on: On, list: Answer | 'missing' = { exitCode: 0, stdout: listBody(PRS) }) {
  const calls: { kind: string; vars: Record<string, string> }[] = []
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('process.run', (_, e) => {
    const argv = [...e.argv]
    expect(argv.slice(0, 3)).toEqual(['gh', 'api', 'graphql'])
    const query = argv[4] ?? ''
    const vars = Object.fromEntries(argv.slice(5).filter((_, i) => i % 2).map(a => a.split(/=(.*)/s).slice(0, 2)))
    const kind = query.includes('enablePullRequestAutoMerge') ? 'arm' : query.includes('mergePullRequest') ? 'merge'
      : query.includes('statusCheckRollup') ? 'checks' : 'list'
    calls.push({ kind, vars })
    let answer: Answer
    if (kind === 'list') {
      if (list === 'missing') throw new Error('spawn gh ENOENT')
      answer = list
    } else if (kind === 'checks') answer = { exitCode: 0, stdout: checksBody(Number(vars.number)) }
    else if (kind === 'merge' && vars.id === 'PR_test113')
      answer = { exitCode: 1, stdout: JSON.stringify({ data: null, errors: [{ message: 'Head branch was modified. Review and try the merge again.' }] }) }
    else if (kind === 'merge') answer = { exitCode: 0, stdout: JSON.stringify({ data: { mergePullRequest: { pullRequest: { number: 1 } } } }) }
    else if (vars.id === 'PR_test111')
      answer = { exitCode: 1, stdout: JSON.stringify({ data: null, errors: [{ message: 'Auto merge is not allowed for this repository' }] }), stderr: 'gh: Auto merge is not allowed for this repository' }
    else answer = { exitCode: 0, stdout: JSON.stringify({ data: { enablePullRequestAutoMerge: { pullRequest: { number: 1 } } } }) }
    return { value: { stderr: '', isStdoutTruncated: false, isStderrTruncated: false, ...answer } }
  })
  return calls
}

const presentation = { isFullscreen: false, columns: 120 }
const command = ($: any, args = '') => $.command.run({ command: 'quiet-merge', args, origin: { kind: 'composer' }, presentation })
const start = ($: any) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
const REPOS = { repos: 'example-org/app', quietMinutes: 30, intervalMinutes: 10 }

test('parseList and classify', () => {
  expect(parseList(' a/b, c/d  e/f ')).toEqual(['a/b', 'c/d', 'e/f'])
  expect(parseList('')).toEqual([])
  const me = (p: Pr, authors = ['@me']) => classify(p, NOW, 30, authors, 'dev-a')
  expect(me(pr(1))).toEqual({ state: 'ARM' })
  expect(me(pr(1, { isDraft: true }))).toBe(null)
  expect(me(pr(1, { labels: { nodes: [{ name: 'Hold' }] } }))).toBe(null)
  expect(me(pr(1, { author: { login: 'dev-b' } }))).toBe(null)
  expect(me(pr(1, { author: { login: 'Dev-B' } }), ['dev-b'])).toEqual({ state: 'ARM' })
  expect(me(pr(1, { author: { login: 'dependabot' } }), ['*'])).toEqual({ state: 'ARM' })
  expect(me(pr(1, { author: null }))).toBe(null)
  expect(me(pr(1, { createdAt: '2026-12-13T08:40:00Z', commits: { nodes: [] } }))).toEqual({ state: 'WAITING', why: 'quiet 20m of 30m' })
  expect(me(pr(1, { reviews: { nodes: [{ submittedAt: '2026-12-13T08:59:00Z' }] } }))).toEqual({ state: 'WAITING', why: 'quiet 1m of 30m' })
  expect(classify(pr(1), NOW, 0, ['@me'], 'dev-a')).toEqual({ state: 'ARM' })
})

test('gate reads only required checks, then refuses what GitHub would merge at once', () => {
  expect(gate([], 'BLOCKED')).toEqual({ state: 'ARM' })
  expect(gate([run('a', 'NEUTRAL'), run('b', 'SKIPPED'), ctx('c', 'SUCCESS'), run('x', 'FAILURE', false)], 'BEHIND')).toEqual({ state: 'ARM' })
  expect(gate([run('a', 'TIMED_OUT'), ctx('c', 'ERROR')], 'BLOCKED').why).toBe('required check failed: a, c')
  expect(gate([run('a', null, true, 'QUEUED'), ctx('c', 'EXPECTED')], 'BLOCKED').why).toBe('required check pending: a, c')
  for (const s of ['CLEAN', 'HAS_HOOKS', 'UNSTABLE']) expect(gate([], s).state).toBe('READY')
})

test('off by default: no repos, no gh, no timer', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const calls = github(on)
  await start($)
  await clock.advance(3 * 3_600_000)
  expect((await command($)).text).toContain('quiet-merge is off')
  expect(calls).toEqual([])
})

test('a sweep arms only quiet, clean-threaded, passing PRs by allowed authors', { options: REPOS }, async ($, on) => {
  mock.clock(on, { now: NOW })
  const calls = github(on)
  await start($)
  const text = (await command($)).text
  expect(text.split('\n')).toEqual([
    'ARMED example-org/app#101 Change 101',
    'WAITING example-org/app#105 Change 105 (1 unresolved review thread)',
    'WAITING example-org/app#106 Change 106 (quiet 15m of 30m)',
    'WAITING example-org/app#107 Change 107 (required check failed: build)',
    'WAITING example-org/app#108 Change 108 (required check pending: build, ci/lint)',
    'READY example-org/app#109 Change 109 (mergeable now; quiet-merge only arms auto-merge, so merge it yourself)',
    'ALREADY_ARMED example-org/app#110 Change 110',
    'ARM_FAILED example-org/app#111 Change 111: Auto merge is not allowed for this repository',
    'WAITING example-org/app#112 Change 112 (merge conflicts)',
  ])
  expect(calls[0]).toEqual({ kind: 'list', vars: { owner: 'example-org', name: 'app' } })
  expect(calls.filter(c => c.kind === 'checks').map(c => c.vars.number)).toEqual(['101', '107', '108', '109', '111'])
  // The arm call carries the head it judged and the configured method; nothing else ever merges.
  expect(calls.filter(c => c.kind === 'arm').map(c => c.vars)).toEqual([
    { id: 'PR_test101', method: 'SQUASH', oid: 'abc101' },
    { id: 'PR_test111', method: 'SQUASH', oid: 'abc111' },
  ])
  // mergeWhenReady is off by default: the READY PR (#109) is not merged.
  expect(calls.some(c => c.kind === 'merge')).toBe(false)
})

const READY_PRS = [
  pr(109, { mergeStateStatus: 'CLEAN' }),
  pr(113, { mergeStateStatus: 'CLEAN' }),
  pr(114, { mergeStateStatus: 'UNSTABLE' }),
  pr(115, { mergeStateStatus: 'CLEAN', comments: { nodes: [{ createdAt: '2026-12-13T08:45:00Z' }] } }),
  pr(116, { mergeStateStatus: 'CLEAN', labels: { nodes: [{ name: 'hold' }] } }),
  pr(101),
]

test('mergeWhenReady merges a quiet mergeable PR with the checked head, and only that', { options: { ...REPOS, mergeWhenReady: true, mergeMethod: 'merge' } }, async ($, on) => {
  mock.clock(on, { now: NOW })
  const calls = github(on, { exitCode: 0, stdout: listBody(READY_PRS) })
  await start($)
  expect((await command($)).text.split('\n')).toEqual([
    'MERGED example-org/app#109 Change 109',
    'MERGE_FAILED example-org/app#113 Change 113: Head branch was modified. Review and try the merge again.',
    'WAITING example-org/app#114 Change 114 (required check failed: build)',
    'WAITING example-org/app#115 Change 115 (quiet 15m of 30m)',
    'ARMED example-org/app#101 Change 101',
  ])
  expect(calls.filter(c => c.kind === 'merge').map(c => c.vars)).toEqual([
    { id: 'PR_test109', method: 'MERGE', oid: 'abc109' },
    { id: 'PR_test113', method: 'MERGE', oid: 'abc113' },
  ])
  expect(calls.filter(c => c.kind === 'arm').map(c => c.vars.id)).toEqual(['PR_test101'])
})

test('mergeWhenReady with dry merges nothing', { options: { ...REPOS, mergeWhenReady: true } }, async ($, on) => {
  mock.clock(on, { now: NOW })
  const calls = github(on, { exitCode: 0, stdout: listBody(READY_PRS) })
  await start($)
  const text = (await command($, 'dry')).text
  expect(text).toContain('WOULD_MERGE example-org/app#109 Change 109')
  expect(text).toContain('WOULD_ARM example-org/app#101 Change 101')
  expect(calls.some(c => c.kind === 'merge' || c.kind === 'arm')).toBe(false)
})

test('dry arms nothing', { options: REPOS }, async ($, on) => {
  mock.clock(on, { now: NOW })
  const calls = github(on)
  await start($)
  const text = (await command($, 'dry')).text
  expect(text).toContain('WOULD_ARM example-org/app#101 Change 101')
  expect(text).toContain('WOULD_ARM example-org/app#111 Change 111')
  expect(calls.some(c => c.kind === 'arm')).toBe(false)
})

test('authors * and merge method come from config', { options: { ...REPOS, authors: '*', mergeMethod: 'rebase' } }, async ($, on) => {
  mock.clock(on, { now: NOW })
  const calls = github(on, { exitCode: 0, stdout: listBody([pr(104, { author: { login: 'dev-b' } })]) })
  await start($)
  expect((await command($)).text).toBe('ARMED example-org/app#104 Change 104')
  expect(calls.find(c => c.kind === 'arm')?.vars.method).toBe('REBASE')
})

test('gh missing or a bad repo name is reported, not thrown', { options: { ...REPOS, repos: 'example-org/app not-a-repo' } }, async ($, on) => {
  mock.clock(on, { now: NOW })
  github(on, 'missing')
  await start($)
  // A run that throws (here: nothing answers it) becomes one ERROR line for that repo.
  const [first, second] = (await command($)).text.split('\n')
  expect(first?.startsWith('ERROR example-org/app: ')).toBe(true)
  expect(second).toBe('SKIPPED not-a-repo: not an owner/name')
})

test('signed out', { options: REPOS }, async ($, on) => {
  mock.clock(on, { now: NOW })
  github(on, { exitCode: 4, stdout: '', stderr: 'To get started with GitHub CLI, please run:  gh auth login' })
  await start($)
  expect((await command($)).text).toBe('ERROR example-org/app: To get started with GitHub CLI, please run:  gh auth login')
})

test('the schedule sweeps every interval and toasts each outcome once', { options: REPOS }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const calls = github(on, { exitCode: 0, stdout: listBody([pr(109, { mergeStateStatus: 'CLEAN' }), pr(106, { comments: { nodes: [{ createdAt: '2026-12-13T08:45:00Z' }] } })]) })
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  await start($)
  await clock.advance(9 * 60_000)
  expect(calls).toEqual([])
  await clock.advance(60_000)
  expect(calls.filter(c => c.kind === 'list').length).toBe(1)
  expect(toasts).toEqual(['quiet-merge: READY example-org/app#109 Change 109 (mergeable now; quiet-merge only arms auto-merge, so merge it yourself)'])
  await clock.advance(10 * 60_000)
  // Twenty minutes in, #106 has been quiet for 35 minutes and is armed; #109's READY is not said again.
  expect(calls.filter(c => c.kind === 'list').length).toBe(2)
  expect(toasts.slice(1)).toEqual(['quiet-merge: ARMED example-org/app#106 Change 106'])
})

test('unknown argument shows usage', { options: REPOS }, async ($, on) => {
  github(on)
  await start($)
  expect((await command($, 'now')).text).toContain('Usage: /quiet-merge [dry]')
})
