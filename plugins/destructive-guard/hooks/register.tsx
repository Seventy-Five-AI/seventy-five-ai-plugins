import type { Register } from 'claude-code'

import { findDestructive, RULES, type Finding } from './detect'

// Cheap first pass: a command with none of these words can't match any rule.
const MAYBE = /drop|truncate|prisma|delete-|s3|destroy|push|reset|clean|rm|ri\b|del|erase|rd\b|remove-item/i

export function describe(found: Finding[]): string {
  const lines = found.map(f => `This command ${f.what}. Safer: ${f.alt}. (rule ${f.rule})`)
  return `destructive-guard: ${lines.join(' ')} This cannot be undone, so it needs your go-ahead.`
}

export const register: Register = (on, options) => {
  const off = new Set(
    String(options.disabledRules ?? '')
      .split(/[\s,]+/)
      .filter(r => (RULES as readonly string[]).includes(r)),
  )

  // An ask, not a deny: the person sees why and the safer way, and can still let it run.
  on('tool.check', async ($, e, next) => {
    const verdict = await next(e)
    if ((e.tool !== 'Bash' && e.tool !== 'PowerShell') || verdict.decision === 'deny') return verdict
    const command = (e.input as { command?: unknown } | undefined)?.command
    if (typeof command !== 'string' || !MAYBE.test(command)) return verdict

    const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))
    const temps = [await $.env.get('TMPDIR'), await $.env.get('TEMP'), await $.env.get('TMP')].filter((d): d is string => !!d)
    const found = await findDestructive(command, e.tool === 'PowerShell' ? 'pwsh' : 'bash', {
      workspace: await $.session.cwd(),
      home,
      temps,
      off,
      git: async (args, cwd) => {
        const r = await $.process.run(['git', ...args], { cwd, timeoutMs: 5000 })
        return { code: r.exitCode, out: r.stdout }
      },
    })
    return found.length ? { decision: 'ask', reason: describe(found) } : verdict
  }).catch(() => ({ decision: 'ask', reason: 'destructive-guard could not check this command, so it asks first.' }))
}
