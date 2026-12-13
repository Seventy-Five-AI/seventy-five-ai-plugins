export type Checks = 'pass' | 'fail' | 'pending' | 'none'
export type Pr = { number: number; title: string; url: string; isDraft: boolean; checks: Checks }
export type Agents = { running: string[]; done: number; failed: number }

declare module 'claude-code' {
  interface PluginState {
    'status-band': {
      agents: Agents
      /** null: gh missing, not signed in, not a GitHub repo, or PRs turned off */
      prs: Pr[] | null
    }
  }
}
