export type Question = { q: string; options: string[]; recommended?: number }
export type Choices = { questions: Question[]; answers: (string | null)[] }

declare module 'claude-code' {
  interface PluginState {
    'open-choices': { open: Shaped<Choices | null> }
  }
}
