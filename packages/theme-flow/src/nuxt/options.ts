import type { ThemeScriptOptions } from '../core/script'

/** Options under `themeFlow` in `nuxt.config`. */
export interface ThemeFlowModuleOptions extends ThemeScriptOptions {
  /**
   * `'auto'` (default): the module creates the controller over `localStorage[key]`.
   * `'manual'`: the app creates it in a client plugin and passes it to `registerTheme`.
   */
  controller?: 'auto' | 'manual'
}
