// An open decision: draft is the answer picked or typed in the pane, not yet sent.
export type Decision = { q: string; options: string[]; recommended?: number; draft?: string }
// How a decision left the open list.
export type How = 'picked' | 'typed' | 'chat' | 'claude' | 'dropped' | 'skipped'
export type Settled = { q: string; answer: string; how: How }
// focus: the normalized question of the card being answered; absent means the first open one.
// paneClosed: the person closed the pane, so new decisions do not reopen it unasked.
export type Board = { open: Decision[]; decided: Settled[]; focus?: string; showDecided?: boolean; paneClosed?: boolean }

declare module 'claude-code' {
  interface PluginState {
    'open-choices': { board: Shaped<Board> }
  }
}
