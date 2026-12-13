export type Question = { q: string; options: string[]; recommended?: number }
// focus: the question being answered or changed; null or absent means the first unanswered one.
export type Choices = { questions: Question[]; answers: (string | null)[]; focus?: number | null }

declare module 'claude-code' {
  interface PluginState {
    'open-choices': { open: Shaped<Choices | null> }
  }
}
