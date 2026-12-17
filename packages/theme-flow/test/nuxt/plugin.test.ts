import { Window } from 'happy-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, type App } from 'vue'
import { THEME_KEY, useTheme, type UseTheme } from 'theme-flow/vue'
import type { ThemeController } from '../../src'

vi.mock('#app', () => ({
  defineNuxtPlugin: (fn: unknown) => fn,
}))

import plugin from '../../src/nuxt/runtime/plugin'
import { registerTheme } from '../../src/nuxt/runtime'
import { createThemeController, memoryStorage } from '../../src'

type Hook = () => unknown
type PluginDef = { name: string; setup(app: unknown): void }
const def = plugin as unknown as PluginDef

const apps: App[] = []

function setup(opts: { themeFlow: Record<string, unknown>; server?: boolean; hydrating?: boolean }) {
  const hooks: Record<string, Hook[]> = {}
  const provide = vi.fn()
  let api: UseTheme | undefined
  const vueApp = createApp(
    defineComponent({
      setup() {
        api = useTheme()
        return () => h('div')
      },
    }),
  )
  apps.push(vueApp)
  const nuxtApp = {
    vueApp,
    $config: { public: { themeFlow: opts.themeFlow } },
    ...(opts.server ? { ssrContext: {} } : {}),
    isHydrating: !!opts.hydrating,
    payload: { serverRendered: !!opts.hydrating },
    hook: (name: string, fn: Hook) => {
      ;(hooks[name] ||= []).push(fn)
    },
    provide,
  }
  def.setup(nuxtApp)
  const provided = () => vueApp._context.provides[THEME_KEY as symbol] as ThemeController | undefined
  const mount = () => {
    vueApp.mount(document.createElement('div'))
    return api!
  }
  const callHook = async (name: string) => {
    for (const fn of hooks[name] ?? []) await fn()
  }
  return { hooks, provide, provided, mount, callHook }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

// Node 26 defines a global `localStorage` getter that shadows happy-dom's; install a real one.
const realStorage = new Window().localStorage

beforeEach(() => {
  vi.stubGlobal('localStorage', realStorage)
  localStorage.clear()
  document.documentElement.className = ''
})
afterEach(() => {
  for (const app of apps.splice(0)) {
    try {
      app.unmount()
    } catch {
      // never mounted
    }
  }
  vi.unstubAllGlobals()
})

describe('nuxt runtime plugin', () => {
  it('server: provides a static controller with the default', async () => {
    const app = setup({ server: true, themeFlow: { controller: 'auto', key: 'theme', default: 'dark' } })
    const theme = app.mount()
    expect(theme.preference.value).toBe('dark')
    expect(theme.resolved.value).toBe('dark')
    expect(theme.systemDark.value).toBe(false)
    expect(theme.ready.value).toBe(false)
    await theme.setPreference('light')
    await theme.toggle()
    expect(theme.resolved.value).toBe('dark')
    expect(localStorage.getItem('theme')).toBeNull()
    // $theme is the same static controller useTheme() gets.
    expect(app.provide).toHaveBeenCalledTimes(1)
    expect(app.provide).toHaveBeenCalledWith('theme', app.provided())
    expect(app.provided()?.state.resolved).toBe('dark')
  })

  it('client auto: provides a real controller over localStorage[key]', async () => {
    localStorage.setItem('theme', 'night')
    const app = setup({ themeFlow: { controller: 'auto', key: 'theme', values: { dark: 'night' }, apply: { darkClass: 'is-dark' } } })
    const theme = app.mount()
    expect(theme.preference.value).toBe('dark')
    expect(theme.resolved.value).toBe('dark')
    expect(document.documentElement.classList.contains('is-dark')).toBe(true)
    await theme.setPreference('light')
    expect(localStorage.getItem('theme')).toBe('light')
    expect(theme.resolved.value).toBe('light')
    expect(app.provide).toHaveBeenCalledWith('theme', app.provided())
  })

  it('client manual: provides nothing', () => {
    const app = setup({ themeFlow: { controller: 'manual', key: 'theme' } })
    expect(app.provided()).toBeUndefined()
    expect(app.provide).not.toHaveBeenCalled()
    expect(() => app.mount()).toThrow('no theme controller provided')
  })

  it('client hydrating a server-rendered page: useTheme keeps the server state until app:suspense:resolve', async () => {
    localStorage.setItem('theme', 'dark')
    const app = setup({ hydrating: true, themeFlow: { controller: 'auto', key: 'theme' } })
    const theme = app.mount()
    await flush()
    expect(theme.preference.value).toBe('system')
    expect(theme.resolved.value).toBe('light')
    await app.callHook('app:suspense:resolve')
    expect(theme.preference.value).toBe('dark')
    expect(theme.resolved.value).toBe('dark')
    // $theme is the real controller, not the held wrapper.
    const real = app.provide.mock.calls[0][1] as ThemeController
    expect(real.state.resolved).toBe('dark')
    expect(app.provided()).not.toBe(real)
  })

  it('registerTheme on the server throws a clear error instead of redefining $theme', () => {
    const provide = vi.fn()
    const vueApp = createApp(defineComponent({ render: () => h('div') }))
    const nuxtApp = { vueApp, $config: { public: { themeFlow: { key: 'theme' } } }, hook: vi.fn(), provide }
    const controller = createThemeController({ storage: memoryStorage() })
    vi.stubGlobal('window', undefined)
    expect(() => registerTheme(nuxtApp, controller)).toThrow(
      new Error('theme-flow: registerTheme() must run on the client (use a plugins/*.client.ts file)'),
    )
    vi.unstubAllGlobals()
    expect(provide).not.toHaveBeenCalled()
    registerTheme(nuxtApp, controller)
    expect(provide).toHaveBeenCalledWith('theme', controller)
    controller.destroy()
  })
})
