import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Choices, Question } from '../types'

const open = atom({ plugin: 'open-choices', key: 'open' } as const, null, { shape: 'v1' })

const INSTRUCTIONS = `When your reply leaves questions or decisions open for the user to answer, end the reply with a fenced code block whose info string is \`choices\`, holding JSON like:

\`\`\`choices
{"questions": [{"q": "Which database should the cache use?", "options": ["Redis", "Postgres", "In memory"], "recommended": 0}]}
\`\`\`

- One entry per open question, at most 4, in the order asked. Each "q" is a short question that makes sense on its own.
- 2 to 5 short, distinct options per question. "recommended" is the 0-based index of the option you recommend; leave it out if you have none.
- The user can always type their own answer, so do not add an "Other" option.
- Still ask the question in your prose: the block is drawn as buttons above the prompt, not as text.
- Leave the block out when nothing is open, for a rhetorical question, or for a yes/no that is only a courtesy.`

// The last ```choices block of a reply, or null when there is none or it does not parse.
function parseChoices(answer: string): Question[] | null {
  const last = [...answer.matchAll(/```choices[^\n]*\n([\s\S]*?)```/g)].at(-1)
  if (!last?.[1]) return null
  try {
    const data: unknown = JSON.parse(last[1])
    const list = Array.isArray(data) ? data : (data as { questions?: unknown })?.questions
    if (!Array.isArray(list)) return null
    const questions = list
      .map((item): Question | null => {
        const { q, options, recommended } = (item ?? {}) as Record<string, unknown>
        if (typeof q !== 'string' || !q.trim() || !Array.isArray(options)) return null
        const labels = options.map(o => String(o).trim()).filter(Boolean).slice(0, 9)
        if (labels.length === 0) return null
        const rec = typeof recommended === 'number' && Number.isInteger(recommended) && recommended >= 0 && recommended < labels.length ? recommended : undefined
        return rec === undefined ? { q: q.trim(), options: labels } : { q: q.trim(), options: labels, recommended: rec }
      })
      .filter((q): q is Question => q !== null)
      .slice(0, 4)
    return questions.length ? questions : null
  } catch {
    return null
  }
}

export const register: Register = on => {
  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)

    return { ...result, sections: [...result.sections, { id: 'open-choices:instructions', text: INSTRUCTIONS, scope: 'session' }] }
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (!e.agentId && e.reason === 'answer') {
      const questions = parseChoices(e.answer)
      await update($, open, () => (questions ? { questions, answers: questions.map(() => null) } : null))
    }

    return result
  })

  // Any submission, typed or picked, answers or moves past the open questions.
  on('prompt.submit', async ($, e, next) => {
    await update($, open, () => null).catch(() => undefined)

    return next(e)
  })

  // The block itself stays in the stored reply but is not drawn: the band shows it.
  on('ui.render', { component: 'CodeBlock' }, ($, e, next) => {
    if (e.props.language !== 'choices') return next(e)
    const { Box, Text } = $.ui.resolve(e)

    return e.props.isClosed ? <Text dimColor>Options are above the prompt</Text> : <Box />
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const choices = await read($, open)
    if (e.props.hasSurvey || !choices) return next(e)

    const { Box, Button, Input, Text } = $.ui.resolve(e)
    const current = choices.answers.findIndex(a => a === null)

    const pick = async (index: number, value: string) => {
      const after: Choices | null = await update($, open, c =>
        c && { ...c, answers: c.answers.map((a, k) => (k === index ? value : a)) },
      )
      if (!after || after.answers.some(a => a === null)) return
      const text =
        after.questions.length === 1
          ? value
          : after.questions.map((q, k) => `${q.q}\n→ ${after.answers[k]}`).join('\n\n')
      // Not awaited: submit resolves only once the new turn is running, which outlasts the 10s press budget.
      // Clear now: while a turn runs the submit is queued, and a band left up invites a second press.
      await update($, open, () => null)
      void $.prompt.submit({ text, asUser: true }).catch(() => undefined)
    }

    const total = choices.questions.length

    return (
      <Box flexDirection="column" borderStyle="round" borderColor="claude" paddingX={1}>
        <Text bold color="claude">
          ◆ Your call{total > 1 ? ` · ${choices.answers.filter(a => a !== null).length}/${total} answered` : ''}
          <Text dimColor> · press a number, or type below</Text>
        </Text>
        {choices.questions.map((q, i) => (
          <Box key={`q${i}`} flexDirection="column" marginTop={1}>
            <Text bold={i === current} color={i === current ? 'claude' : undefined} dimColor={i !== current}>
              {total > 1 ? `${i + 1}. ` : ''}
              {q.q}
            </Text>
            {choices.answers[i] !== null ? (
              <Text color="success">  ✓ {choices.answers[i]}</Text>
            ) : i === current ? (
              <Box flexDirection="column" paddingLeft={2}>
                {q.options.map((option, j) =>
                  j === q.recommended ? (
                    <Button
                      key={`q${i}-o${j}`}
                      plain
                      hotkey={String(j + 1)}
                      label={`${option} (recommended)`}
                      onPress={() => pick(i, option)}
                    >
                      <Text bold>{option}</Text> <Text color="success">★ recommended</Text>
                    </Button>
                  ) : (
                    <Button key={`q${i}-o${j}`} plain hotkey={String(j + 1)} label={option} onPress={() => pick(i, option)} />
                  ),
                )}
                <Input
                  key={`q${i}-own`}
                  placeholder="Or type your own answer"
                  submitLabel="answer"
                  onSubmit={value => (value.trim() ? pick(i, value.trim()) : undefined)}
                />
              </Box>
            ) : null}
          </Box>
        ))}
        <Box marginTop={1}>
          <Button key="dismiss" plain dimColor role="dismiss" label="Dismiss" onPress={() => update($, open, () => null)} />
        </Box>
      </Box>
    )
  })
}
