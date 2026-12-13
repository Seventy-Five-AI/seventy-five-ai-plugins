// Reads gh commands out of a shell line. Only the chained segment that runs the gh command counts,
// so `git branch -d old && gh pr create` is not a draft.
const segments = (cmd: unknown) => String(cmd ?? '').split(/&&|\|\||;|\||\r?\n/)
const ENV_PREFIX = String.raw`^\s*(\w+=\S*\s+)*`
const isCreate = (s: string) => new RegExp(ENV_PREFIX + String.raw`gh\s+pr\s+create\b`).test(s)
const isReady = (s: string) => new RegExp(ENV_PREFIX + String.raw`gh\s+pr\s+ready\b`).test(s)

export const isDraftCreate = (cmd: unknown) => segments(cmd).some(s => isCreate(s) && /(^|\s)(--draft|-d)(=true)?(?=\s|$)/.test(s))
export const isUndoReady = (cmd: unknown) => segments(cmd).some(s => isReady(s) && /\s--undo\b/.test(s))
export const createsPr = (cmd: unknown) => segments(cmd).some(isCreate)
export const isMcpCreate = (tool: string) => tool.startsWith('mcp__') && /create_pull_request$/.test(tool)

const PR_URL = /https:\/\/[^\s"'/]+\/([^/\s"']+\/[^/\s"']+)\/pull\/(\d+)/

// The first pull request URL in a tool's output: { url, repo, number }.
export function prUrlIn(output: unknown) {
  const m = (typeof output === 'string' ? output : JSON.stringify(output ?? '')).match(PR_URL)
  return m ? { url: m[0], repo: m[1] ?? '', number: m[2] ?? '' } : undefined
}
