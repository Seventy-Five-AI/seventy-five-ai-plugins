import { expect, test } from 'claude-code/testing'

import { findCreates, hasIssueLink, optedIn, repoFromRemote } from './detect'

test('issue links are recognised', () => {
  for (const ok of ['Closes #12', 'fixes #3', 'Resolved: #9', 'Refs #44', 'Part of #7', 'closes acme/app#5', 'Fixes https://github.com/acme/app/issues/8', 'Summary\n\nCloses #1\n'])
    expect([ok, hasIssueLink(ok)]).toEqual([ok, true])
  for (const no of ['', 'Fix the bug', 'See #12', 'Closes the gap', 'issue 12', 'Closes #', 'prefixes #2'])
    expect([no, hasIssueLink(no)]).toEqual([no, false])
})

test('gh pr create is found with its body source', () => {
  expect(findCreates('gh pr create --title "x" --body "Closes #4"')).toEqual([{ fill: false, web: false, body: 'Closes #4' }])
  expect(findCreates("gh pr create -t x -b 'Refs #2'")[0]?.body).toBe('Refs #2')
  expect(findCreates('gh pr create --body=Closes')[0]?.body).toBe('Closes')
  expect(findCreates('git push -u origin HEAD && gh pr create --body-file pr.md -R acme/app')[0]).toEqual({ fill: false, web: false, bodyFile: 'pr.md', repo: 'acme/app' })
  expect(findCreates('gh pr create --fill')[0]?.fill).toBe(true)
  expect(findCreates('gh pr create -w')[0]?.web).toBe(true)
  const heredoc = `gh pr create --title "t" --body "$(cat <<'EOF'\n## Summary\nThings (and more).\n\nCloses #42\nEOF\n)"`
  expect(hasIssueLink(findCreates(heredoc)[0]?.body ?? '')).toBe(true)
  expect(findCreates("gh pr create --body @'\nRefs #3\n'@")[0]?.body).toContain('Refs #3')
  for (const none of ['echo "gh pr create --body x"', 'gh pr list', 'git commit -m "gh pr create"', 'gh issue create --body x'])
    expect([none, findCreates(none)]).toEqual([none, []])
})

test('repo names and opt-in', () => {
  expect(repoFromRemote('https://github.com/Acme/App.git\n')).toBe('acme/app')
  expect(repoFromRemote('git@github.com:acme/app.git')).toBe('acme/app')
  expect(repoFromRemote('https://github.com/acme/app')).toBe('acme/app')
  expect(optedIn('', 'acme/app')).toBe(false)
  expect(optedIn('acme/app, acme/web', 'acme/web')).toBe(true)
  expect(optedIn('acme/app', 'other/app')).toBe(false)
  expect(optedIn('*', undefined)).toBe(true)
})

test('in an opted-in repo, a PR without an issue link is refused', { options: { repos: 'acme/app' } }, async ($, on) => {
  const ran: string[] = []
  on('tool.call', (_, e) => {
    ran.push(e.tool === 'Bash' ? e.command : e.tool)
    return { result: {} }
  })
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'git@github.com:acme/app.git\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))

  const no = await $.tool.call({ tool: 'Bash', command: 'gh pr create --title "x" --body "Adds a thing"' })
  expect(no.deny).toContain('links no issue')
  expect(no.deny).toContain('Closes #N')
  expect((await $.tool.call({ tool: 'Bash', command: 'gh pr create --fill' })).deny).toContain('--fill')
  expect((await $.tool.call({ tool: 'Bash', command: 'gh pr create --title x' })).deny).toContain('no --body')
  expect(ran).toEqual([])

  await $.tool.call({ tool: 'Bash', command: 'gh pr create --title "x" --body "Closes #12"' })
  await $.tool.call({ tool: 'Bash', command: "gh pr create --body-file - <<'EOF'\nRefs #3\nEOF" })
  await $.tool.call({ tool: 'Bash', command: 'git status' })
  expect(ran.length).toBe(3)
})

test('other repos and the default config pass untouched', { options: { repos: 'acme/app' } }, async ($, on) => {
  on('tool.call', () => ({ result: {} }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'https://github.com/other/thing.git', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  expect((await $.tool.call({ tool: 'Bash', command: 'gh pr create --body "no link"' })).deny).toBeUndefined()
  expect((await $.tool.call({ tool: 'Bash', command: 'gh pr create -R acme/app --body "no link"' })).deny).toContain('links no issue')
})

test('off by default', async ($, on) => {
  on('tool.call', () => ({ result: {} }))
  expect((await $.tool.call({ tool: 'Bash', command: 'gh pr create --body "no link"' })).deny).toBeUndefined()
})
