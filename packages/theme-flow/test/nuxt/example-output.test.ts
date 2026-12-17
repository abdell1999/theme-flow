import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { themeScript } from '../../src/core/script'

// Output of `pnpm -C examples/nuxt-app generate`. Skipped when the example has not been generated.
const indexHtml = join(import.meta.dirname, '../../../../examples/nuxt-app/.output/public/index.html')

// The `themeFlow` options in examples/nuxt-app/nuxt.config.ts.
const exampleOptions = {
  key: 'tf-demo',
  values: { system: 'auto' },
  apply: { darkClass: 'dark', themeColor: { light: '#ffffff', dark: '#111111' } },
}

describe('nuxt example output', () => {
  it.skipIf(!existsSync(indexHtml))('has the theme script in <head>, before any module script', () => {
    const html = readFileSync(indexHtml, 'utf8')
    const head = /<head[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1]
    expect(head).toBeDefined()

    const expected = themeScript(exampleOptions)
    const scripts = [...head!.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => ({
      attrs: m[1],
      text: m[2],
      index: m.index,
    }))
    const theme = scripts.find((s) => s.text === expected)
    expect(theme, 'no <script> in <head> whose text is themeScript(options)').toBeDefined()

    const firstModule = scripts.find((s) => /\btype\s*=\s*["']?module\b/i.test(s.attrs))
    if (firstModule) expect(theme!.index).toBeLessThan(firstModule.index)
  })
})
