export type Mode = 'on' | 'off'

declare module 'claude-code' {
  interface PluginState {
    'phi-guard': { mode: Shaped<Mode>; allowOnce: Shaped<boolean> }
  }
}
