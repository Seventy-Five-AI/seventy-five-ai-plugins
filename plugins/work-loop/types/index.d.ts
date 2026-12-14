export type Status = 'todo' | 'doing' | 'pr-open' | 'done' | 'blocked'

export type Summary = {
  name: string
  counts: Record<Status, number>
  /** loop.maxActive from the file, when set */
  maxActive?: number
  /** ids of blocked items: each waits on a decision or an action from the user */
  blocked: string[]
  /** ids of doing items whose updatedAt is older than loop.stallMinutes */
  stalled: string[]
}

declare module 'claude-code' {
  interface PluginState {
    'work-loop': {
      /** null: no state file, or the band is off */
      summary: Summary | null
    }
  }
}
