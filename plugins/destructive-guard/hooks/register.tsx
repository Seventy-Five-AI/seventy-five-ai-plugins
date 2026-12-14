import type { Register } from 'claude-code'

import { findDestructive, RULES, type Finding } from './detect'

// Cheap first pass: a command with none of these words can't match any rule.
const MAYBE = /drop|truncate|prisma|delete-|s3|destroy|push|reset|clean|rm|ri\b|del|erase|rd\b|remove-item/i

export function describe(found: Finding[], command: string): string {
  const lines = found.map(f => `This command ${f.what}. Safer: ${f.alt}. (rule ${f.rule})`).join(' ')
  if (found.every(f => f.unsure)) return `destructive-guard: ${lines} This cannot be undone, so it needs your go-ahead.`
  return `destructive-guard blocked this: ${lines} This cannot be undone, so Claude does not run it. Tell the person what it would destroy and the safer way. If they still want it, they run it themselves by typing \`! ${command}\` at the prompt, or turn rule ${[...new Set(found.map(f => f.rule))].join(', ')} off in the plugin's disabledRules setting. Do not retry it or reach the same result another way.`
}

export const register: Register = (on, options) => {
  const off = new Set(
    String(options.disabledRules ?? '')
      .split(/[\s,]+/)
      .filter(r => (RULES as readonly string[]).includes(r)),
  )

  // A deny when it is sure: a person's ask can be approved by a stray Esc as the dialog
  // opens (reproduced on 2.1.346), and the dialog does not show the reason. An ask only
  // when it could not check (git status failed), where blocking outright would be wrong.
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
    if (!found.length) return verdict
    return { decision: found.some(f => !f.unsure) ? 'deny' : 'ask', reason: describe(found, command) }
  }).catch(() => ({ decision: 'ask', reason: 'destructive-guard could not check this command, so it asks first.' }))
}
