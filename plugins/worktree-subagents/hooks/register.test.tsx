import { expect, test } from 'claude-code/testing'

import { createsPr, isDraftCreate, isUndoReady, prUrlIn } from './pr'

test('reads draft PR commands out of a shell line', () => {
  expect(isDraftCreate('gh pr create --draft --title x')).toBe(true)
  expect(isDraftCreate('git push -u origin b && gh pr create -d --fill')).toBe(true)
  expect(isDraftCreate('GH_REPO=a/b gh pr create --draft=true')).toBe(true)
  expect(isDraftCreate('gh pr create --title x --body "Closes #1"')).toBe(false)
  expect(isDraftCreate('git branch -d old && gh pr create --fill')).toBe(false)
  expect(isDraftCreate('echo "gh pr create --draft"')).toBe(false)
  expect(isUndoReady('gh pr ready 12 --undo')).toBe(true)
  expect(isUndoReady('gh pr ready 12')).toBe(false)
  expect(createsPr('git push && gh pr create --fill')).toBe(true)
  expect(createsPr('gh pr view 5')).toBe(false)
  expect(prUrlIn('https://github.com/acme/app/pull/42\n')).toEqual({ url: 'https://github.com/acme/app/pull/42', repo: 'acme/app', number: '42' })
})

test('draft PRs are refused; ready ones run', async ($, on) => {
  const ran: string[] = []
  on('tool.call', (_, e) => {
    ran.push(e.tool)
    return { result: {} }
  })

  expect((await $.tool.call({ tool: 'Bash', command: 'gh pr create --draft --fill' })).deny).toContain('No draft PRs')
  expect((await $.tool.call({ tool: 'Bash', command: 'gh pr ready 3 --undo' })).deny).toContain('No draft PRs')
  expect((await $.tool.call({ tool: 'mcp__github__create_pull_request', draft: true } as never)).deny).toContain('No draft PRs')
  expect(ran).toEqual([])

  await $.tool.call({ tool: 'Bash', command: 'git branch -d old && gh pr create --fill' })
  await $.tool.call({ tool: 'mcp__github__create_pull_request', draft: false } as never)
  expect(ran).toEqual(['Bash', 'mcp__github__create_pull_request'])
})

test('once a PR is created the agent is told the next steps', async ($, on) => {
  on('tool.call', (_, e) => ({
    result: { stdout: (e as { command?: string }).command === 'gh pr create --fill' ? 'https://github.com/acme/app/pull/7\n' : 'https://github.com/acme/app/pull/7' },
  }))

  const made = await $.tool.call({ tool: 'Bash', command: 'gh pr create --fill' })
  expect(made.context?.join('\n')).toContain('https://github.com/acme/app/pull/7 is open')
  expect(made.context?.join('\n')).toContain('gh pr edit 7 -R acme/app')

  const viewed = await $.tool.call({ tool: 'Bash', command: 'gh pr view 7' })
  expect(viewed.context).toBeUndefined()
})

test('the worktree rule is added to the system prompt', async ($, on) => {
  on('prompt.compose', () => ({ sections: [{ id: 'intro', text: 'You are Claude.', scope: 'shared' }] }))
  const { sections } = await $.prompt.compose({ model: 'm', promptModel: 'm', surfaces: [], tools: [], outputStyle: null, traits: [] })
  expect(sections.map(s => s.id)).toEqual(['intro', 'worktree-subagents:rule'])
  expect(sections[1]?.text).toContain('background subagent')
})

const END = { reason: 'logout', sessionId: 's1', resume: {} } as never

test('session end does nothing while allowedRepos is empty', async ($, on) => {
  const runs: string[][] = []
  on('process.run', (_, e) => {
    runs.push([...e.argv])
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  await $.session.end(END)
  expect(runs).toEqual([])
})

test('session end launches the worktree finisher for the listed repos', { options: { allowedRepos: 'acme/app' } }, async ($, on) => {
  const runs: string[][] = []
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_ROOT: '/plugins/worktree-subagents' } }))
  on('process.run', (_, e) => {
    runs.push([...e.argv])
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  await $.session.end(END)
  expect(runs.length).toBe(1)
  expect(runs[0]?.[0]).toBe('node')
  expect(runs[0]?.[1]).toContain('scripts/worktree-finish.mjs')
  expect(runs[0]?.slice(2)).toEqual(['--detach', '--repos', 'acme/app'])

  await $.session.end({ ...(END as object), reason: 'clear' } as never)
  expect(runs.length).toBe(1)
})
