import { addImports, addPlugin, createResolver, defineNuxtModule } from '@nuxt/kit'
// Types only; @nuxt/schema comes with nuxt and is declared as an optional peer for strict installs.
import type { NuxtModule } from '@nuxt/schema'
import type { ThemeController } from '../core/controller'
import { themeScript } from '../core/script'
import type { ThemeFlowModuleOptions } from './options'

/** Options under `themeFlow` in `nuxt.config`. */
export interface ModuleOptions extends ThemeFlowModuleOptions {}

declare module '#app' {
  interface NuxtApp {
    /** Provided by the theme-flow runtime: the real controller on the client (`useTheme()` wraps it during hydration), a static one with the default on the server. */
    $theme: ThemeController
  }
}

const nuxtModule: NuxtModule<ModuleOptions> = defineNuxtModule<ModuleOptions>({
  meta: { name: 'theme-flow', configKey: 'themeFlow' },
  defaults: { controller: 'auto' },
  setup(options, nuxt) {
    if (!options.key) throw new Error('theme-flow: themeFlow.key is required in nuxt.config')
    // Throws a TypeError when apply.target is not 'html'.
    const script = themeScript(options)

    const publicConfig = (nuxt.options.runtimeConfig.public ||= {})
    publicConfig.themeFlow = options

    // First in <head>, so the theme is on <html> before any stylesheet paints.
    const app = nuxt.options.app
    const head = (app.head ||= {})
    head.script = [{ key: 'theme-flow', innerHTML: script, tagPriority: 'critical' }, ...(head.script ?? [])]

    const { resolve } = createResolver(import.meta.url)
    // Universal: on the server it provides a static controller with the default preference.
    addPlugin(resolve('./runtime/plugin'))
    addImports({ name: 'useTheme', from: 'theme-flow/vue' })
    // The runtime plugin imports #app, so Nuxt must transform it.
    const build = (nuxt.options.build ||= {} as typeof nuxt.options.build)
    build.transpile = [...(build.transpile ?? []), resolve('./runtime')]
    // Pre-bundled in dev, the auto-import and the runtime plugin could get two copies of the injection key.
    const vite = (nuxt.options.vite ||= {})
    const optimizeDeps = (vite.optimizeDeps ||= {})
    optimizeDeps.exclude = [...(optimizeDeps.exclude ?? []), 'theme-flow', 'theme-flow/vue']
  },
})

export default nuxtModule
