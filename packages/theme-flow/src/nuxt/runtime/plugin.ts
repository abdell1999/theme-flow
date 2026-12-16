import { defineNuxtPlugin } from '#app'
import { provideTheme } from 'theme-flow/vue'
import { createThemeController } from '../../core/controller'
import { localStorageStorage } from '../../core/storage'
import { serverState, staticController } from './held'
import { registerTheme, themeFlowOptions } from './index'

export default defineNuxtPlugin({
  name: 'theme-flow',
  setup(nuxtApp) {
    const options = themeFlowOptions(nuxtApp)
    // Nuxt replaces import.meta.server at build time; elsewhere (tests) ssrContext tells.
    const server = typeof import.meta.server === 'boolean' ? import.meta.server : !!nuxtApp.ssrContext
    if (server) {
      const controller = staticController(serverState(options.default))
      provideTheme(nuxtApp.vueApp, controller)
      nuxtApp.provide('theme', controller)
      return
    }
    const mode = (nuxtApp.$config.public.themeFlow as { controller?: string } | undefined)?.controller
    // In manual mode the app creates the controller and calls registerTheme.
    if (mode === 'manual') return
    const { key, ...rest } = options
    registerTheme(nuxtApp, createThemeController({ storage: localStorageStorage(key), ...rest }))
  },
})
