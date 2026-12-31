import type { ThemeScriptOptions } from '../core/script'

/** Options under `themeFlow` in `nuxt.config`. */
export interface ThemeFlowModuleOptions extends Omit<ThemeScriptOptions, 'key'> {
  /** `localStorage` key where the preference is kept. Default `'theme-flow'`. */
  key?: string
  /**
   * `'auto'` (default): the module creates the controller over `localStorage[key]`.
   * `'manual'`: the app creates it in a client plugin and passes it to `registerTheme`.
   */
  controller?: 'auto' | 'manual'
}
