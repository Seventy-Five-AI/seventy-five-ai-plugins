export type Mode = 'on' | 'off'

declare module 'claude-code' {
  interface PluginState {
    'secret-safe': { mode: Shaped<Mode>; allowOnce: Shaped<boolean> }
  }
}
