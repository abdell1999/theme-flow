// Just what the runtime plugin uses from Nuxt; the app's own generated types take over there.
declare module '#app' {
  /** Augmented by module.ts with `$theme`, as in a real Nuxt app. */
  export interface NuxtApp {}
  export interface ThemeFlowNuxtPlugin {
    name?: string
    setup: (nuxtApp: import('./runtime/index').NuxtAppLike & { ssrContext?: unknown }) => void
  }
  export function defineNuxtPlugin(plugin: ThemeFlowNuxtPlugin): ThemeFlowNuxtPlugin
}

interface ImportMeta {
  /** Replaced by Nuxt at build time; absent elsewhere. */
  readonly server?: boolean
}
