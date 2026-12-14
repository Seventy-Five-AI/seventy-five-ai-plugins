import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { EngineInterface } from 'claude-code'

import { argsText, findPhi, isOutbound, uploadedFiles } from './detect'

// How much of each uploaded file is read; the README states the cap.
const FILE_CAP = 256 * 1024

// The text of the local files a shell command uploads: the first FILE_CAP bytes of each, binaries (a NUL byte) skipped.
async function uploadedText($: EngineInterface, command: string) {
  const read: string[] = []
  const texts: string[] = []
  for (const raw of uploadedFiles(command).slice(0, 8)) {
    const home = /^~[\/\\]/.test(raw) ? ((await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))) : undefined
    const path = home ? home + raw.slice(1) : raw
    const st = await $.fs.stat(path).catch(() => undefined)
    if (st?.kind !== 'file') continue
    const text = String(await $.fs.read(path, { length: Math.min(st.size, FILE_CAP) }).catch(() => ''))
    if (!text || text.includes('\u0000')) continue
    read.push(raw)
    texts.push(text)
  }
  return { read, text: texts.join('\n') }
}

const mode = atom({ plugin: 'phi-guard', key: 'mode' } as const, 'on', { shape: 'v1' })
const allowOnce = atom({ plugin: 'phi-guard', key: 'allowOnce' } as const, false, { shape: 'v1' })

const HELP = 'Usage: /phi-guard [on | off | allow]. allow lets the next blocked call through once.'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'phi-guard',
      description: 'PHI guard: status, on, off, or allow the next blocked call once',
    })

    return next(e)
  })

  // Only the person, at their own prompt, can relax the guard: never the model or another plugin.
  on('command.run', { command: 'phi-guard' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    const isPerson = e.origin.kind === 'composer' || e.origin.kind === 'bridge'
    if ((arg === 'off' || arg === 'allow') && !isPerson) return { text: 'phi-guard: only you can do that, by typing it at the prompt.' }
    if (arg === 'on' || arg === 'off') {
      await update($, mode, () => arg)
      return { text: `phi-guard is ${arg}.` }
    }
    if (arg === 'allow') {
      await update($, allowOnce, () => true)
      return { text: 'phi-guard will let the next blocked call through, once.' }
    }
    if (arg) return { text: HELP }

    return { text: `phi-guard is ${await read($, mode)}. ${HELP}` }
  })

  on('tool.call', async ($, e, next) => {
    if (!isOutbound(e) || (await read($, mode)) === 'off') return next(e)
    const files = e.tool === 'Bash' || e.tool === 'PowerShell' ? await uploadedText($, e.command) : { read: [], text: '' }
    const found = [...new Set([...findPhi(argsText(e)), ...findPhi(files.text)])]
    if (!found.length) return next(e)
    const where = files.read.length && findPhi(files.text).length ? ` (checked the file it uploads: ${files.read.join(', ')})` : ''

    if (await read($, allowOnce)) {
      await update($, allowOnce, () => false)
      $.ui.toast(`phi-guard let a ${e.tool} call through, as you allowed (${found.join(', ')})${where}`)
      return next(e)
    }

    $.ui.toast(`phi-guard blocked a ${e.tool} call: it held a ${found.join(', ')}${where}`)
    return {
      deny:
        `phi-guard blocked this ${e.tool} call: its arguments look like they hold protected health information ` +
        `(${found.join(', ')})${where}. Do not repeat or quote the values. Remove them or replace them with clearly synthetic data, then try again. ` +
        'If this is a false positive, tell the user; only they can let it through, by typing /phi-guard allow.',
    }
  }).catch(($, e, next) =>
    // Fail closed for outbound calls: a broken guard must not wave PHI through.
    next.called || !isOutbound(e) ? next(e) : { deny: 'phi-guard could not check this call, so it blocked it. Tell the user.' },
  )
}
