import type { EngineInterface, Register } from 'claude-code'

// One open PR as LIST asks for it.
export type Pr = {
  id: string
  number: number
  title: string
  isDraft: boolean
  createdAt: string
  headRefOid: string
  mergeStateStatus: string
  author: { login: string } | null
  autoMergeRequest: { enabledAt: string } | null
  labels: { nodes: { name: string }[] }
  reviewThreads: { nodes: { isResolved: boolean }[] }
  reviews: { nodes: { submittedAt: string | null }[] }
  comments: { nodes: { createdAt: string }[] }
  commits: { nodes: { commit: { committedDate: string } }[] }
}

// A status check rollup entry: a CheckRun or a StatusContext.
export type Check = { __typename: string; name?: string; context?: string; status?: string; conclusion?: string | null; state?: string; isRequired: boolean }

export type Verdict = { state: 'ALREADY_ARMED' | 'WAITING' | 'READY' | 'ARM'; why?: string }

const REPO = /^[\w.-]+\/[\w.-]+$/
const METHOD = { squash: 'SQUASH', merge: 'MERGE', rebase: 'REBASE' } as const
const PASSED = new Set(['SUCCESS', 'NEUTRAL', 'SKIPPED'])
const PENDING = new Set(['PENDING', 'EXPECTED'])
// The states in which GitHub merges at once rather than arming auto-merge.
const MERGEABLE_NOW = new Set(['CLEAN', 'HAS_HOOKS', 'UNSTABLE'])
const TOASTED = new Set(['ARMED', 'ARM_FAILED', 'READY', 'MERGED', 'MERGE_FAILED'])

const LIST = `query($owner:String!,$name:String!){viewer{login} repository(owner:$owner,name:$name){
pullRequests(states:OPEN,first:50,orderBy:{field:CREATED_AT,direction:DESC}){nodes{
id number title isDraft createdAt headRefOid mergeStateStatus author{login} autoMergeRequest{enabledAt}
labels(first:20){nodes{name}} reviewThreads(first:100){nodes{isResolved}}
reviews(last:1){nodes{submittedAt}} comments(last:1){nodes{createdAt}} commits(last:1){nodes{commit{committedDate}}}}}}}`

const CHECKS = `query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){
commits(last:1){nodes{commit{statusCheckRollup{contexts(first:100){nodes{__typename
... on CheckRun{name status conclusion isRequired(pullRequestNumber:$number)}
... on StatusContext{context state isRequired(pullRequestNumber:$number)}}}}}}}}}}`

// The API call behind auto-merge. Unlike `gh pr merge --auto`, it never merges a PR that is mergeable now,
// and expectedHeadOid refuses it if a commit landed after the checks were read.
const ARM = `mutation($id:ID!,$method:PullRequestMergeMethod!,$oid:GitObjectID!){
enablePullRequestAutoMerge(input:{pullRequestId:$id,mergeMethod:$method,expectedHeadOid:$oid}){pullRequest{number}}}`

// Only with mergeWhenReady on, for a PR GitHub could merge now. Same head guard.
const MERGE = `mutation($id:ID!,$method:PullRequestMergeMethod!,$oid:GitObjectID!){
mergePullRequest(input:{pullRequestId:$id,mergeMethod:$method,expectedHeadOid:$oid}){pullRequest{number}}}`

export const parseList = (value: unknown) => String(value ?? '').split(/[\s,]+/).filter(Boolean)

export function classify(pr: Pr, now: number, quietMinutes: number, authors: string[], viewer: string): Verdict | null {
  const login = (pr.author?.login ?? '').toLowerCase()
  const isAllowed = authors.some(a => a === '*' || (a === '@me' ? viewer : a).toLowerCase() === login)
  if (pr.isDraft || !isAllowed || pr.labels.nodes.some(l => l.name.toLowerCase() === 'hold')) return null
  if (pr.autoMergeRequest) return { state: 'ALREADY_ARMED' }
  const open = pr.reviewThreads.nodes.filter(t => !t.isResolved).length
  if (open) return { state: 'WAITING', why: `${open} unresolved review thread${open > 1 ? 's' : ''}` }
  const last = Math.max(
    ...[pr.createdAt, pr.reviews.nodes[0]?.submittedAt, pr.comments.nodes[0]?.createdAt, pr.commits.nodes[0]?.commit.committedDate]
      .filter((d): d is string => !!d)
      .map(d => Date.parse(d)),
  )
  const quiet = Math.floor((now - last) / 60_000)
  if (quiet < quietMinutes) return { state: 'WAITING', why: `quiet ${quiet}m of ${quietMinutes}m` }
  if (pr.mergeStateStatus === 'DIRTY') return { state: 'WAITING', why: 'merge conflicts' }
  return { state: 'ARM' }
}

// After classify says ARM: the required checks, then whether GitHub would merge it at once.
export function gate(checks: readonly Check[], mergeStateStatus: string): Verdict {
  const failed: string[] = []
  const pending: string[] = []
  for (const c of checks) {
    if (!c.isRequired) continue
    const s = c.__typename === 'CheckRun' ? (c.status === 'COMPLETED' ? c.conclusion ?? '' : 'PENDING') : c.state ?? ''
    if (!PASSED.has(s)) (PENDING.has(s) ? pending : failed).push(c.name ?? c.context ?? '?')
  }
  if (failed.length) return { state: 'WAITING', why: `required check failed: ${failed.join(', ')}` }
  if (pending.length) return { state: 'WAITING', why: `required check pending: ${pending.join(', ')}` }
  if (MERGEABLE_NOW.has(mergeStateStatus)) return { state: 'READY', why: 'mergeable now; quiet-merge only arms auto-merge, so merge it yourself' }
  return { state: 'ARM' }
}

const graphql = (query: string, vars: Record<string, string | number>) => [
  'gh', 'api', 'graphql', '-f', `query=${query}`,
  // -F only for numbers: it would turn a numeric-looking string into a number.
  ...Object.entries(vars).flatMap(([k, v]) => [typeof v === 'number' ? '-F' : '-f', `${k}=${v}`]),
]

async function gh($: EngineInterface, argv: string[]): Promise<any> {
  const r = await $.process.run(argv, { timeoutMs: 30_000 })
  let body: any
  try { body = JSON.parse(r.stdout) } catch { body = undefined }
  const error = body?.errors?.[0]?.message
  if (r.exitCode !== 0 || error || !body?.data) throw new Error(error ?? (r.stderr.trim().split('\n')[0] || `gh exited ${r.exitCode}`))
  return body.data
}

const firstLine = (e: unknown) => (e instanceof Error ? e.message : String(e)).split('\n')[0]

type Config = { repos: string[]; authors: string[]; quietMinutes: number; method: string; mergeWhenReady: boolean }

export async function sweep($: EngineInterface, cfg: Config, isDry: boolean): Promise<string[]> {
  const lines: string[] = []
  for (const repo of cfg.repos) {
    if (!REPO.test(repo)) { lines.push(`SKIPPED ${repo}: not an owner/name`); continue }
    const [owner = '', name = ''] = repo.split('/')
    let data: any
    try { data = await gh($, graphql(LIST, { owner, name })) } catch (e) { lines.push(`ERROR ${repo}: ${firstLine(e)}`); continue }
    const now = await $.clock.now()
    for (const pr of (data.repository?.pullRequests.nodes ?? []) as Pr[]) {
      const tag = `${repo}#${pr.number} ${pr.title}`
      let v = classify(pr, now, cfg.quietMinutes, cfg.authors, data.viewer.login)
      if (!v) continue
      if (v.state === 'ARM') {
        try {
          const c = await gh($, graphql(CHECKS, { owner, name, number: pr.number }))
          v = gate(c.repository.pullRequest.commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? [], pr.mergeStateStatus)
        } catch (e) { lines.push(`ERROR ${tag}: ${firstLine(e)}`); continue }
      }
      const isMerge = v.state === 'READY' && cfg.mergeWhenReady
      if (v.state !== 'ARM' && !isMerge) { lines.push(`${v.state} ${tag}${v.why ? ` (${v.why})` : ''}`); continue }
      const [verb, query] = isMerge ? ['MERGE', MERGE] : ['ARM', ARM]
      if (isDry) { lines.push(`WOULD_${verb} ${tag}`); continue }
      try {
        await gh($, graphql(query, { id: pr.id, method: cfg.method, oid: pr.headRefOid }))
        lines.push(`${isMerge ? 'MERGED' : 'ARMED'} ${tag}`)
      } catch (e) { lines.push(`${verb}_FAILED ${tag}: ${firstLine(e)}`) }
    }
  }
  return lines
}

const run = { isBusy: false }
const toasted = new Set<string>()

// One sweep at a time: the timer and /quiet-merge share it. null when one is running.
async function guarded($: EngineInterface, cfg: Config, isDry: boolean) {
  if (run.isBusy) return null
  run.isBusy = true
  try { return await sweep($, cfg, isDry) } finally { run.isBusy = false }
}

export const register: Register = (on, options) => {
  const cfg: Config = {
    repos: parseList(options.repos),
    authors: parseList(options.authors || '@me'),
    quietMinutes: Math.max(0, Number(options.quietMinutes ?? 30)),
    method: METHOD[options.mergeMethod as keyof typeof METHOD] ?? 'SQUASH',
    mergeWhenReady: options.mergeWhenReady === true,
  }
  const everyMin = Number(options.intervalMinutes ?? 10)
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await $.command.register({ name: 'quiet-merge', description: 'Sweep the listed repositories now and arm auto-merge on quiet PRs (dry: only report)' })
    if (cfg.repos.length && everyMin > 0)
      $.clock.every(Math.max(5, everyMin) * 60_000, async () => {
        // Say each outcome once per PR, not on every sweep.
        const fresh = ((await guarded($, cfg, false)) ?? []).filter(l => TOASTED.has(l.slice(0, l.indexOf(' '))) && !toasted.has(l))
        fresh.forEach(l => toasted.add(l))
        if (fresh.length) $.ui.toast(`quiet-merge: ${fresh.join('; ')}`)
      })
    return result
  })

  on('command.run', { command: 'quiet-merge' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg && arg !== 'dry') return { text: 'Usage: /quiet-merge [dry]. dry reports what it would arm and arms nothing.' }
    if (!cfg.repos.length) return { text: 'quiet-merge is off: no repositories are listed. Add owner/name entries to its repos option in /plugin.' }
    const lines = await guarded($, cfg, arg === 'dry')
    if (!lines) return { text: 'quiet-merge: a sweep is already running.' }
    return { text: lines.length ? lines.join('\n') : `quiet-merge: no open PRs by ${cfg.authors.join(', ')} in ${cfg.repos.join(', ')}.` }
  })
}
