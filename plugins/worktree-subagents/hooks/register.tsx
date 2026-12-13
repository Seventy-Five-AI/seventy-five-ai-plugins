import type { Register } from 'claude-code'

import { createsPr, isDraftCreate, isMcpCreate, isUndoReady, prUrlIn } from './pr'

export const RULE = `# Worktree work runs in background subagents
The person multitasks in this chat, so keep it free.
- Hand any task that works in a git worktree (implementing, testing, committing, pushing, opening the PR) to a background subagent, one per worktree; the worktree-subagents:worktree-worker agent type is made for it. Don't do that work in the main chat.
- Give the subagent a complete brief: the worktree path, the branch, the linked issue, what is done so far, the repository's PR and issue rules, and what "finished" means.
- While it runs, keep answering the person's other requests. When it finishes, give its outcome (PR link, test results, anything left open) in a few lines.
- The main chat keeps the decisions: questions for the person, choosing the next item, anything outward-facing that needs confirmation. A subagent that hits one of those stops and reports back instead of guessing.
- Quick lookups or one-line edits in a worktree can stay in the main chat. If you are already the subagent working in a worktree, do the work yourself.
- No draft pull requests: open a PR only when the work is ready, without --draft. Not ready yet? Push the branch and leave the PR for later.`

const NO_DRAFTS =
  'No draft PRs. Open a PR only when the work is ready: committed, verified locally, the linked issue in the body if the repository asks for one, ' +
  'its PR template filled. Then create it without --draft so it is ready for review. Not ready yet? Push the branch and leave the PR for later.'

const nextSteps = (url: string, repo: string, n: string) =>
  [
    `PR ${url} is open and ready for review. Do not merge it yourself or turn on auto-merge unless the person asked you to.`,
    `- If it must not merge yet (a decision is pending, more commits are coming), say so in the PR and in your report; a hold label helps if the repository uses one: \`gh pr edit ${n} -R ${repo} --add-label hold\`.`,
    '- If it advances an issue without finishing it (Refs #N), comment on the issue with what this PR lands and what remains.',
    '- Then report back with the PR link and finish. The worktree is pushed and removed when its session ends; the branch is kept.',
  ].join('\n')

export const register: Register = (on, options) => {
  const repos = String(options.allowedRepos ?? '').trim()

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)
    return { sections: [...composed.sections, { id: 'worktree-subagents:rule', text: RULE, scope: 'session' }] }
  })

  on('tool.call', async ($, e, next) => {
    const input = e as unknown as Record<string, unknown>
    const isShell = e.tool === 'Bash' || e.tool === 'PowerShell'
    const isMcp = isMcpCreate(e.tool)
    if (!isShell && !isMcp) return next(e)

    if (isShell ? isDraftCreate(input.command) || isUndoReady(input.command) : input.draft === true) return { deny: NO_DRAFTS }
    if (isShell && !createsPr(input.command)) return next(e)

    const ran = await next(e)
    if (ran.deny !== undefined || ran.isError) return ran
    const pr = prUrlIn(ran.text ?? ran.result)
    return pr ? { ...ran, context: [...(ran.context ?? []), nextSteps(pr.url, pr.repo, pr.number)] } : ran
    // Fail open: this is a workflow nudge, not a security guard, so a bug here must not block the shell.
  }).catch(($, e, next) => next(e))

  // A session-end hook gets about 1.5 s, so it only launches the worker, which detaches and does the slow part.
  on('session.end', async ($, e, next) => {
    if (repos && e.reason !== 'clear' && e.reason !== 'unload') {
      try {
        const env = await $.process.hookEnv()
        await $.process.run(['node', `${env.CLAUDE_PLUGIN_ROOT}/scripts/worktree-finish.mjs`, '--detach', '--repos', repos], {
          env,
          timeoutMs: 1000,
        })
      } catch {
        // No node, or it was slow to start: the worktree stays as it is, which loses nothing.
      }
    }
    return next(e)
  })
}
