import { addImports, addPlugin, addTypeTemplate, createResolver, defineNuxtModule } from '@nuxt/kit'
// Types only; @nuxt/schema comes with nuxt and is declared as an optional peer for strict installs.
import type { NuxtModule } from '@nuxt/schema'
import type { ThemeController } from '../core/controller'
import { themeScript } from '../core/script'
import type { ThemeFlowModuleOptions } from './options'

/** Options under `themeFlow` in `nuxt.config`. */
export interface ModuleOptions extends ThemeFlowModuleOptions {}

/** Types the app sees (`.nuxt/types/theme-flow.d.ts`); the augmentation below only reaches the config program. */
const typeTemplate = `import type { ThemeController } from 'theme-flow'
declare module '#app' { interface NuxtApp { $theme: ThemeController } }
declare module 'vue' { interface ComponentCustomProperties { $theme: ThemeController } }
export {}
`

declare module '#app' {
  interface NuxtApp {
    /** Provided by the theme-flow runtime: the real controller on the client (`useTheme()` wraps it during hydration), a static one with the default on the server. */
    $theme: ThemeController
  }
}

const nuxtModule: NuxtModule<ModuleOptions> = defineNuxtModule<ModuleOptions>({
  meta: { name: 'theme-flow', configKey: 'themeFlow' },
  defaults: { controller: 'auto', key: 'theme-flow' },
  setup(options, nuxt) {
    const { key } = options
    if (!key) throw new Error('theme-flow: themeFlow.key cannot be empty in nuxt.config')
    // Throws a TypeError when apply.target is not 'html'.
    const script = themeScript({ ...options, key })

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
    // module.d.ts is only loaded by the config program, so the app gets $theme from this template.
    addTypeTemplate({ filename: 'types/theme-flow.d.ts', getContents: () => typeTemplate })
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
