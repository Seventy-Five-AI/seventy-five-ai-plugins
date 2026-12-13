import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import { findSecretPrints } from './detect'

const mode = atom({ plugin: 'secret-safe', key: 'mode' } as const, 'on', { shape: 'v1' })
const allowOnce = atom({ plugin: 'secret-safe', key: 'allowOnce' } as const, false, { shape: 'v1' })

const HELP = 'Usage: /secret-safe [on | off | allow]. allow lets the next blocked command run once.'

const STEER =
  'Do not print secret values, and do not try another command that prints them. Resolve them at runtime instead: ' +
  'pass a reference the consuming tool resolves (for example a CloudFormation or CDK dynamic reference such as ' +
  '{{resolve:secretsmanager:<secret-id>:SecretString:<json-key>}}), read the variable from the environment inside the program that needs it, ' +
  'pipe the value straight into its consumer (gh auth token | docker login --password-stdin), or capture it without printing (export X=$(...)). ' +
  'To check that a variable is set, print only that: test -n "$X" && echo set.'

const isShell = (tool: string) => tool === 'Bash' || tool === 'PowerShell'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'secret-safe',
      description: 'Secret guard: status, on, off, or allow the next blocked command once',
    })

    return next(e)
  })

  // Only the person, at their own prompt, can relax the guard: never the model or another plugin.
  on('command.run', { command: 'secret-safe' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    const isPerson = e.origin.kind === 'composer' || e.origin.kind === 'bridge'
    if ((arg === 'off' || arg === 'allow') && !isPerson) return { text: 'secret-safe: only you can do that, by typing it at the prompt.' }
    if (arg === 'on' || arg === 'off') {
      await update($, mode, () => arg)
      return { text: `secret-safe is ${arg}.` }
    }
    if (arg === 'allow') {
      await update($, allowOnce, () => true)
      return { text: 'secret-safe will let the next blocked command run, once.' }
    }
    if (arg) return { text: HELP }

    return { text: `secret-safe is ${await read($, mode)}. ${HELP}` }
  })

  on('tool.call', async ($, e, next) => {
    if ((e.tool !== 'Bash' && e.tool !== 'PowerShell') || (await read($, mode)) === 'off') return next(e)
    const found = findSecretPrints(e.command, e.tool === 'PowerShell' ? 'pwsh' : 'bash')
    if (!found.length) return next(e)

    if (await read($, allowOnce)) {
      await update($, allowOnce, () => false)
      $.ui.toast(`secret-safe let a command through, as you allowed (${found.join(', ')})`)
      return next(e)
    }

    $.ui.toast(`secret-safe blocked a command that would print ${found.join(', ')}`)
    return {
      deny:
        `secret-safe blocked this command: it would print ${found.join(', ')} into the conversation. ${STEER} ` +
        'If this is a false positive, tell the user; only they can let it through, by typing /secret-safe allow.',
    }
  }).catch(($, e, next) =>
    // Fail closed for shell calls: a broken guard must not wave a secret through.
    next.called || !isShell(e.tool) ? next(e) : { deny: 'secret-safe could not check this command, so it blocked it. Tell the user.' },
  )
}
