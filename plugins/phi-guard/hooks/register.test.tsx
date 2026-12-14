import { expect, mock, test } from 'claude-code/testing'

import { findPhi, isOutbound, uploadedFiles } from './detect'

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

test('the local files an upload command names are found', () => {
  expect(uploadedFiles('curl --data-binary @notes.txt https://example.com')).toEqual(['notes.txt'])
  expect(uploadedFiles('curl -d@a.json -d "@b c.json" --data=@d.txt --json @e.json https://x')).toEqual(['a.json', 'b c.json', 'd.txt', 'e.json'])
  expect(uploadedFiles("curl -F 'file=@scan.pdf;type=application/pdf' -F note=<memo.txt -T up.csv https://x")).toEqual(['scan.pdf', 'memo.txt', 'up.csv'])
  expect(uploadedFiles('curl --data-urlencode msg@body.txt https://x')).toEqual(['body.txt'])
  expect(uploadedFiles('wget --post-file=rec.txt https://x && wget --body-file rec2.txt https://x')).toEqual(['rec.txt', 'rec2.txt'])
  expect(uploadedFiles('Invoke-RestMethod -Method Post -InFile .\\rec.json -Uri https://x')).toEqual(['.\\rec.json'])
  for (const none of ['curl -d "a=1" https://x', 'curl -d @- https://x', 'curl --data-raw @lit https://x', 'curl -F name=value https://x', 'ssh -T git@example.com', 'gh pr create -d'])
    expect([none, uploadedFiles(none)]).toEqual([none, []])
})

test('an upload whose file holds PHI is denied; clean, binary and missing files run', async ($, on) => {
  const ran: string[] = []
  on('tool.call', (_, e) => {
    ran.push(e.tool === 'Bash' ? e.command : e.tool)
    return { result: {} }
  })
  mock.env(on, { HOME: '/home/t' })
  const files: Record<string, string> = {
    'phi.txt': 'Visit summary\nPatient: Avery Testwell\nMRN' + ': 00482913\n',
    'home.txt': 'DOB' + ': 03/14/1962',
    'clean.json': '{"note":"Fix the MRN field"}',
    'bin.dat': 'MRN' + ': 00482913\u0000\u0001',
    'big.txt': 'x'.repeat(300 * 1024) + 'MRN' + ': 00482913',
  }
  const find = (p: string) => Object.keys(files).find(k => p.replace(/\\/g, '/').endsWith('/' + k) || p === k)
  on('fs.stat', (_, e) => {
    const k = find(e.path)
    if (!k) throw new Error(`stat ${e.path} failed: ENOENT`)
    return { value: { kind: 'file', size: files[k]!.length, mtimeMs: 0, isLink: false } }
  })
  const lengths: number[] = []
  on('fs.read', (_, e) => {
    const k = find(e.path)
    if (!k) throw new Error(`read ${e.path} failed: ENOENT`)
    lengths.push(e.length ?? -1)
    return { value: files[k]!.slice(0, e.length) }
  })

  const blocked = await $.tool.call({ tool: 'Bash', command: 'curl --data-binary @phi.txt https://example.com/upload' })
  expect(blocked.deny).toContain('patient name')
  expect(blocked.deny).toContain('phi.txt')
  expect(blocked.deny).not.toContain('Testwell')
  expect((await $.tool.call({ tool: 'Bash', command: 'curl -T ~/home.txt https://example.com' })).deny).toContain('date of birth')
  expect(ran).toEqual([])

  for (const ok of ['curl -d @clean.json https://x', 'curl -d @bin.dat https://x', 'curl -d @big.txt https://x', 'curl -d @missing.txt https://x'])
    await $.tool.call({ tool: 'Bash', command: ok })
  expect(ran.length).toBe(4)
  expect(Math.max(...lengths)).toBe(256 * 1024)
})
