import { expect, test } from 'claude-code/testing'

import { findPhi, isOutbound } from './detect'

test('finds identifiers, and passes ordinary development text', () => {
  expect(findPhi('Patient SSN 512-44-8790 on file')).toEqual(['SSN'])
  expect(findPhi('MBI 1EG4-TE5-MK73')).toEqual(['Medicare ID (MBI)'])
  expect(findPhi('MRN: 00482913')).toEqual(['medical record number'])
  expect(findPhi('DOB: 03/14/1962')).toEqual(['date of birth'])
  expect(findPhi('Patient: Maria Gonzalez, Dx: E11.9')).toEqual(['patient name', 'diagnosis code'])
  for (const ok of [
    'Fix the MRN field validation (#1102)',
    'Use 123-45-6789 as the fixture SSN',
    'ICD-10 E11.9 maps to type 2 diabetes',
    'mrn: string; dob: Date',
    'commit a3644afb9 and version 2026-12-13',
    'Patient: string',
  ])
    expect(findPhi(ok)).toEqual([])
})

test('only calls that leave the machine are checked', () => {
  expect(isOutbound({ tool: 'Bash', command: 'gh issue create --title x' })).toBe(true)
  expect(isOutbound({ tool: 'Bash', command: 'grep -rn MRN src' })).toBe(false)
  expect(isOutbound({ tool: 'mcp__claude_ai_Slack__slack_send_message' })).toBe(true)
  expect(isOutbound({ tool: 'mcp__claude_ai_Slack__slack_read_channel' })).toBe(false)
  expect(isOutbound({ tool: 'WebFetch' })).toBe(true)
  expect(isOutbound({ tool: 'Write' })).toBe(false)
})

test('an outbound call holding PHI is denied without echoing it; clean ones run', async ($, on) => {
  const ran: string[] = []
  on('tool.call', (_, e) => {
    ran.push(e.tool)
    return { result: {} }
  })

  const blocked = await $.tool.call({ tool: 'Bash', command: 'gh issue create --body "DOB: 03/14/1962, MRN 00482913"' })
  expect(blocked.deny).toContain('date of birth')
  expect(blocked.deny).not.toContain('1962')
  expect(ran).toEqual([])

  await $.tool.call({ tool: 'Bash', command: 'gh issue create --body "Fix the MRN field"' })
  await $.tool.call({ tool: 'Bash', command: 'echo "DOB: 03/14/1962"' })
  expect(ran).toEqual(['Bash', 'Bash'])
})

test('a call a person allows goes through once; the model cannot allow', async ($, on) => {
  on('tool.call', () => ({ result: {} }))
  const call = () => $.tool.call({ tool: 'WebFetch', url: 'https://example.com/?ssn=512-44-8790', prompt: 'x' })

  const byModel = await $.command.run({ command: 'phi-guard', args: 'allow', origin: { kind: 'sdk' } })
  expect(byModel.text).toContain('only you')
  expect((await call()).deny).toContain('SSN')

  await $.command.run({ command: 'phi-guard', args: 'allow', origin: { kind: 'composer' } })
  expect((await call()).deny).toBeUndefined()
  expect((await call()).deny).toContain('SSN')
})
