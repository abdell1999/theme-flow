import { beforeEach, describe, expect, it, vi } from 'vitest'
import { themeScript } from '../../src/core/script'

const kit = vi.hoisted(() => ({
  addPlugin: vi.fn(),
  addImports: vi.fn(),
  addTypeTemplate: vi.fn(),
}))

vi.mock('@nuxt/kit', () => ({
  defineNuxtModule: (def: unknown) => def,
  createResolver: () => ({ resolve: (p: string) => `/pkg/dist/nuxt/${p.replace('./', '')}` }),
  addPlugin: kit.addPlugin,
  addImports: kit.addImports,
  addTypeTemplate: kit.addTypeTemplate,
}))

import module from '../../src/nuxt/module'

type Def = {
  meta: { name: string; configKey: string }
  defaults: Record<string, unknown>
  setup(options: Record<string, unknown>, nuxt: unknown): void
}
const def = module as unknown as Def

type FakeOptions = {
  runtimeConfig: { public?: Record<string, unknown> }
  app: { head: { script?: unknown[] } }
  vite: { optimizeDeps?: { exclude?: string[] } }
  build?: { transpile?: unknown[] }
}

function fakeNuxt(options: Partial<FakeOptions> = {}): { options: FakeOptions } {
  return { options: { runtimeConfig: {}, app: { head: {} }, vite: {}, ...options } }
}

const opts = { controller: 'auto', key: 'theme', default: 'dark', values: { dark: 'night' }, apply: { attribute: 'data-theme' } }

describe('nuxt module', () => {
  beforeEach(() => vi.clearAllMocks())

  it('declares meta and defaults', () => {
    expect(def.meta).toEqual({ name: 'theme-flow', configKey: 'themeFlow' })
    expect(def.defaults).toEqual({ controller: 'auto', key: 'theme-flow' })
  })

  it('works with nothing configured: the script and the app read the same key', () => {
    const nuxt = fakeNuxt()
    def.setup({ ...def.defaults }, nuxt)
    expect(nuxt.options.app.head.script).toEqual([
      { key: 'theme-flow', innerHTML: themeScript({ key: 'theme-flow' }), tagPriority: 'critical' },
    ])
    expect(nuxt.options.runtimeConfig.public).toEqual({ themeFlow: { controller: 'auto', key: 'theme-flow' } })
  })

  it('throws with an empty key', () => {
    expect(() => def.setup({ controller: 'auto', key: '' }, fakeNuxt())).toThrow(
      new Error('theme-flow: themeFlow.key cannot be empty in nuxt.config'),
    )
  })

  it('throws with target body', () => {
    expect(() => def.setup({ controller: 'auto', key: 'theme', apply: { target: 'body' } }, fakeNuxt())).toThrow(TypeError)
  })

  it('puts the script first in app.head.script with key theme-flow', () => {
    const other = { src: '/other.js' }
    const nuxt = fakeNuxt({ app: { head: { script: [other] } } })
    def.setup({ ...opts }, nuxt)
    const { controller: _controller, ...scriptOptions } = opts
    expect(nuxt.options.app.head.script).toEqual([
      { key: 'theme-flow', innerHTML: themeScript(scriptOptions as Parameters<typeof themeScript>[0]), tagPriority: 'critical' },
      other,
    ])
    const bare = fakeNuxt({ app: {} as FakeOptions['app'] })
    def.setup({ ...opts }, bare)
    expect(bare.options.app.head.script).toHaveLength(1)
  })

  it('stores the options in runtimeConfig.public.themeFlow', () => {
    const nuxt = fakeNuxt({ runtimeConfig: { public: { other: 1 } } })
    def.setup({ ...opts }, nuxt)
    expect(nuxt.options.runtimeConfig.public).toEqual({ other: 1, themeFlow: opts })
    const bare = fakeNuxt()
    def.setup({ ...opts }, bare)
    expect(bare.options.runtimeConfig.public).toEqual({ themeFlow: opts })
  })

  it('adds the plugin and the useTheme auto-import from theme-flow/vue', () => {
    const nuxt = fakeNuxt({ build: { transpile: ['other'] } })
    def.setup({ ...opts }, nuxt)
    expect(kit.addPlugin).toHaveBeenCalledWith('/pkg/dist/nuxt/runtime/plugin')
    expect(kit.addImports).toHaveBeenCalledWith({ name: 'useTheme', from: 'theme-flow/vue' })
    expect(nuxt.options.build?.transpile).toEqual(['other', '/pkg/dist/nuxt/runtime'])
  })

  it('excludes theme-flow and theme-flow/vue from optimizeDeps', () => {
    const nuxt = fakeNuxt({ vite: { optimizeDeps: { exclude: ['other'] } } })
    def.setup({ ...opts }, nuxt)
    expect(nuxt.options.vite.optimizeDeps?.exclude).toEqual(['other', 'theme-flow', 'theme-flow/vue'])
  })

  it('registers a type template that gives the app $theme on NuxtApp and in templates', () => {
    def.setup({ ...opts }, fakeNuxt())
    expect(kit.addTypeTemplate).toHaveBeenCalledTimes(1)
    const template = kit.addTypeTemplate.mock.calls[0][0] as { filename: string; getContents(): string }
    expect(template.filename).toBe('types/theme-flow.d.ts')
    expect(template.getContents()).toBe(
      "import type { ThemeController } from 'theme-flow'\n" +
        "declare module '#app' { interface NuxtApp { $theme: ThemeController } }\n" +
        "declare module 'vue' { interface ComponentCustomProperties { $theme: ThemeController } }\n" +
        'export {}\n',
    )
  })
})
