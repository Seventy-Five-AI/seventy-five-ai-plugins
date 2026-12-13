// Patient identifiers, written for precision over recall: a guard that blocks
// ordinary work gets turned off. Each finding names a kind, never the value.

export type Finding = 'SSN' | 'Medicare ID (MBI)' | 'medical record number' | 'date of birth' | 'patient name' | 'diagnosis code'

// Well-known fake SSNs used in docs and fixtures.
const FAKE_SSNS = new Set(['123-45-6789', '078-05-1120', '219-09-9999'])

const SSN = /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g
// CMS MBI: 11 characters, letters exclude S, L, O, I, B, Z; dashes optional (1EG4-TE5-MK73).
const L = '[AC-HJKMNP-RT-Y]'
const A = '[AC-HJKMNP-RT-Y0-9]'
const MBI = new RegExp(`\\b[1-9]${L}${A}\\d-?${L}${A}\\d-?${L}${L}\\d\\d\\b`)
const MRN = /\b(?:MRN|medical record (?:number|no\.?|#)|patient id)\s*[:#=]?\s*(?=[A-Z0-9-]*\d)[A-Z0-9-]{4,}\b/i
const DOB =
  /\b(?:DOB|D\.O\.B\.?|date of birth|birth\s?date)\s*[:=]?\s*(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}-\d{2}-\d{2}|[A-Z][a-z]{2,8}\.? \d{1,2},? \d{4})/i
const NAME = /\b(?:[Pp]atient|PATIENT|[Pp]t)(?:\s+[Nn]ame)?\s*[:=]\s*[A-Z][a-z'-]+(?:,?\s+[A-Z][a-z'-]+)+/
const ICD = /\b(?:dx|diagnosis|icd-?10(?:-cm)?)\b\s*(?:code)?\s*[:#=]?\s*[A-TV-Z]\d[0-9A-Z](?:\.[0-9A-Z]{1,4})?\b/i

export function findPhi(text: string): Finding[] {
  const found: Finding[] = []
  if ([...text.matchAll(SSN)].some(m => !FAKE_SSNS.has(m[0]))) found.push('SSN')
  if (MBI.test(text)) found.push('Medicare ID (MBI)')
  if (MRN.test(text)) found.push('medical record number')
  if (DOB.test(text)) found.push('date of birth')
  if (NAME.test(text)) found.push('patient name')
  // A diagnosis is PHI once it is tied to a person: it counts only beside an identifier.
  if (found.length && ICD.test(text)) found.push('diagnosis code')
  return found
}

// Every string in a tool's arguments, joined.
export function textOf(value: unknown, depth = 0): string {
  if (typeof value === 'string') return value
  if (depth > 8 || value === null || typeof value !== 'object') return ''
  return Object.values(value).map(v => textOf(v, depth + 1)).filter(Boolean).join('\n')
}

const RESERVED = new Set(['tool', 'tool_use_id', 'consent', 'agentId', 'requestMeta'])

const OUTBOUND_SHELL =
  /\b(?:gh\s+(?:issue|pr|api|release|gist|repo|discussion)|git\s+(?:commit|tag|notes|push)|curl|wget|http|Invoke-WebRequest|Invoke-RestMethod|iwr|irm|aws|az|gcloud|ssh|scp|sftp|rsync|wrangler|vercel|netlify|npm\s+publish|sendmail|mail)\b/
const MCP_WRITE =
  /(?:^|_)(?:create|send|post|reply|comment|update|edit|add|save|publish|upload|forward|write|draft|schedule|share|transition|mutate|execute|submit|import|upsert|set|place|push|merge|invite|notify|message|batch)/i

// Does this call send its arguments somewhere outside the machine?
export function isOutbound(e: { tool: string } & Record<string, unknown>): boolean {
  if (e.tool === 'WebFetch' || e.tool === 'WebSearch') return true
  if (e.tool === 'Bash' || e.tool === 'PowerShell') return typeof e.command === 'string' && OUTBOUND_SHELL.test(e.command)
  if (e.tool.startsWith('mcp__')) return MCP_WRITE.test(e.tool.split('__').slice(2).join('__'))
  return false
}

export function argsText(e: Record<string, unknown>): string {
  return textOf(Object.fromEntries(Object.entries(e).filter(([k]) => !RESERVED.has(k))))
}
