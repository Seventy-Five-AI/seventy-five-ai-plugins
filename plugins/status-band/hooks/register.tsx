import { atom, read, update } from 'claude-code'
import type { AgentInfo, EngineInterface, Register } from 'claude-code'

import type { Agents, Checks, Pr } from '../types'

const agentsAtom = atom({ plugin: 'status-band', key: 'agents' } as const, { running: [], done: 0, failed: 0 })
const prsAtom = atom({ plugin: 'status-band', key: 'prs' } as const, null)

const AGENT_POLL_MS = 3_000
const TURN_REFRESH_GAP_MS = 15_000
const MAX_PRS = 8

const ACTIVE = new Set(['pending', 'running', 'waiting', 'idle'])
const FAILED = new Set(['failed', 'killed'])
const BAD = new Set(['FAILURE', 'ERROR', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE'])
const WAITING = new Set(['PENDING', 'EXPECTED', 'QUEUED', 'IN_PROGRESS', 'WAITING', 'REQUESTED'])

type Check = { status?: string; conclusion?: string; state?: string }

// One rollup entry is a CheckRun (status + conclusion) or a StatusContext (state).
export const summarise = (rollup: readonly Check[] | null | undefined): Checks => {
  if (!rollup?.length) return 'none'
  const states = rollup.map(c => (c.status && c.status !== 'COMPLETED' ? c.status : c.conclusion || c.state || ''))
  if (states.some(s => BAD.has(s))) return 'fail'
  if (states.some(s => WAITING.has(s) || s === '')) return 'pending'
  return 'pass'
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

type Scope = 'mine' | 'all' | 'off'
const fetchState = { lastAt: -Infinity, isFetching: false }

async function refreshAgents($: EngineInterface) {
  const list: AgentInfo[] = await $.agent.list().catch(() => [])
  const next: Agents = {
    running: list.filter(a => ACTIVE.has(a.status)).map(a => a.name || a.description || a.type),
    done: list.filter(a => a.status === 'completed').length,
    failed: list.filter(a => FAILED.has(a.status)).length,
  }
  if (!sameJson(next, await read($, agentsAtom))) await update($, agentsAtom, () => next)
}

async function refreshPrs($: EngineInterface, scope: Scope) {
  if (scope === 'off' || fetchState.isFetching) return
  fetchState.isFetching = true
  fetchState.lastAt = await $.clock.now()
  let prs: Pr[] | null = null
  try {
    const argv = ['gh', 'pr', 'list', '--state', 'open', '--limit', String(MAX_PRS),
      '--json', 'number,title,url,isDraft,statusCheckRollup']
    if (scope === 'mine') argv.push('--author', '@me')
    const { exitCode, stdout } = await $.process.run(argv, { timeoutMs: 20_000 })
    // Not signed in, not a GitHub repo, no network: the PR row just stays away.
    if (exitCode === 0) {
      const rows = JSON.parse(stdout) as Array<Pr & { statusCheckRollup?: Check[] }>
      prs = rows.map(r => ({ number: r.number, title: r.title, url: r.url, isDraft: r.isDraft, checks: summarise(r.statusCheckRollup) }))
    }
  } catch {
    // gh missing, timed out or printed something else: same quiet fallback.
  } finally {
    fetchState.isFetching = false
  }
  if (!sameJson(prs, await read($, prsAtom))) await update($, prsAtom, () => prs)
}

export const register: Register = (on, options) => {
  const scope: Scope = options.prScope === 'all' || options.prScope === 'off' ? options.prScope : 'mine'
  const prEveryMs = Math.max(30, Number(options.prRefreshSeconds) || 90) * 1000

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    $.clock.every(AGENT_POLL_MS, () => void refreshAgents($))
    $.clock.every(prEveryMs, () => void refreshPrs($, scope))
    $.clock.after(0, () => void refreshPrs($, scope))
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await refreshAgents($)
    if (!e.agentId && (await $.clock.now()) - fetchState.lastAt >= TURN_REFRESH_GAP_MS) $.clock.after(0, () => void refreshPrs($, scope))
    return result
  })

  // Another plugin (open-choices, for one) also draws in the band: take this
  // plugin's row out and draw it folded to one line above the others, so the
  // band stays short and the interactive row sits next to the prompt.
  on('ui.render', { component: 'AbovePromptList' }, async ($, e, next) => {
    const others = e.props.rows.filter(r => r.plugin !== 'status-band')
    if (!others.length || others.length === e.props.rows.length) return next(e)
    const folded = await drawBand($, $.ui.resolve(e), true)
    const rest = await next({ ...e, props: { ...e.props, rows: others } })
    const { Box } = $.ui.resolve(e)
    return <Box flexDirection="column">{folded}{rest}</Box>
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    return (await drawBand($, $.ui.resolve(e), false)) ?? next(e)
  })
}

const MARK: Record<Checks, [string, string | undefined]> = {
  pass: ['✓', 'green'],
  fail: ['✗', 'red'],
  pending: ['●', 'yellow'],
  none: ['·', undefined],
}

async function drawBand($: EngineInterface, els: ReturnType<EngineInterface['ui']['resolve']>, isFolded: boolean) {
  const agents = await read($, agentsAtom)
  const prs = await read($, prsAtom)
  const hasAgents = agents.running.length + agents.done + agents.failed > 0
  const hasPrs = !!prs?.length
  if (!hasAgents && !hasPrs) return null
  const { Box, Text, Link } = els

  const agentText = [
    agents.running.length ? `${agents.running.length} running` + (isFolded ? '' : `: ${agents.running.join(', ')}`) : '',
    agents.done ? `${agents.done} done` : '',
    agents.failed ? `${agents.failed} failed` : '',
  ].filter(Boolean).join(' · ')

  const agentRow = hasAgents && (
    <Text key="agents" dimColor={!agents.running.length} wrap="truncate-end">
      <Text color={agents.failed ? 'red' : agents.running.length ? 'yellow' : undefined}>agents </Text>
      {agentText}
    </Text>
  )

  const prRow = hasPrs && (
    <Box key="prs" flexDirection="row" flexWrap="wrap">
      <Text dimColor>PRs </Text>
      {prs!.map(pr => (
        <Box key={`pr-${pr.number}`} flexDirection="row" marginRight={1}>
          <Link href={pr.url} label={`#${pr.number}`} />
          <Text color={MARK[pr.checks][1]}>{MARK[pr.checks][0]}</Text>
          {pr.isDraft ? <Text dimColor>draft</Text> : null}
        </Box>
      ))}
    </Box>
  )

  return isFolded
    ? <Box flexDirection="row">{agentRow}{agentRow && prRow ? <Text dimColor> | </Text> : null}{prRow}</Box>
    : <Box flexDirection="column">{agentRow}{prRow}</Box>
}
