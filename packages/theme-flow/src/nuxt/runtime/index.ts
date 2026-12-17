import type { App } from 'vue'
import { provideTheme } from 'theme-flow/vue'
import type { ThemeController, ThemeControllerOptions } from '../../core/controller'
import type { ThemeFlowModuleOptions } from '../options'
import { heldController, serverState } from './held'

/** The parts of Nuxt's `nuxtApp` that theme-flow uses. */
export interface NuxtAppLike {
  vueApp: App
  $config: { public: Record<string, unknown> }
  isHydrating?: boolean
  payload?: { serverRendered?: boolean }
  hook(name: 'app:suspense:resolve', fn: () => void): unknown
  provide(name: string, value: unknown): unknown
}

/**
 * The module options from `runtimeConfig.public.themeFlow`, ready for `createThemeController`:
 * `createThemeController({ storage: localStorageStorage(key), ...rest })`.
 */
export function themeFlowOptions(nuxtApp: { $config: { public: Record<string, unknown> } }): Required<
  Pick<ThemeControllerOptions, 'default'>
> &
  Pick<ThemeControllerOptions, 'values' | 'apply'> & { key: string } {
  const options = (nuxtApp.$config.public.themeFlow ?? {}) as Partial<ThemeFlowModuleOptions>
  return { key: options.key as string, default: options.default ?? 'system', values: options.values, apply: options.apply }
}

/**
 * Makes `controller` what `useTheme()` returns and `nuxtApp.$theme`. While a server-rendered page
 * hydrates, `useTheme()` keeps the server's state until `app:suspense:resolve`, so the HTML matches.
 * With `controller: 'manual'`, call it from a client plugin; on the server it throws.
 */
export function registerTheme(nuxtApp: NuxtAppLike, controller: ThemeController): void {
  // Nuxt replaces import.meta.server at build time; elsewhere (tests) the lack of window tells.
  const server = typeof import.meta.server === 'boolean' ? import.meta.server : typeof window === 'undefined'
  if (server) throw new Error('theme-flow: registerTheme() must run on the client (use a plugins/*.client.ts file)')
  let provided = controller
  if (nuxtApp.isHydrating && nuxtApp.payload?.serverRendered) {
    const held = heldController(controller, serverState(themeFlowOptions(nuxtApp).default))
    nuxtApp.hook('app:suspense:resolve', () => held.release())
    provided = held.controller
  }
  provideTheme(nuxtApp.vueApp, provided)
  nuxtApp.provide('theme', controller)
}
