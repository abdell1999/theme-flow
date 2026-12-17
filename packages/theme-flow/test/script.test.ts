import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createThemeController } from '../src/core/controller'
import { themeScript, type SerializableApplyOptions, type ThemeScriptOptions } from '../src/core/script'
import { localStorageStorage } from '../src/core/storage'
import type { ThemePreference, ValueMap } from '../src/core/types'
import { toStored } from '../src/core/values'

const html = () => document.documentElement
const KEY = 'theme'

/** Leaves `<html>` without attributes and the document without a theme-color meta. */
function cleanDocument() {
  for (const name of html().getAttributeNames()) html().removeAttribute(name)
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove())
}

function stubSystem(dark: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-color-scheme: dark)' && dark,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }))
}

function snapshot() {
  const el = html()
  const meta = document.querySelector('meta[name="theme-color"]')
  return {
    className: el.className.split(/\s+/).filter(Boolean).sort().join(' '),
    attributes: el
      .getAttributeNames()
      .filter((n) => n !== 'class' && n !== 'style')
      .sort()
      .map((n) => `${n}=${el.getAttribute(n)}`),
    colorScheme: el.style.colorScheme,
    themeColor: meta ? meta.getAttribute('content') : null,
  }
}

function runScript(options: ThemeScriptOptions) {
  cleanDocument()
  new Function(themeScript(options))()
  return snapshot()
}

function runController(options: ThemeScriptOptions) {
  cleanDocument()
  const c = createThemeController({
    storage: localStorageStorage(options.key),
    default: options.default,
    values: options.values,
    apply: options.apply,
  })
  c.destroy()
  return snapshot()
}

beforeEach(() => {
  cleanDocument()
  localStorage.clear()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  cleanDocument()
  localStorage.clear()
})

describe('themeScript', () => {
  it('matches the controller for every option combination', () => {
    const applies: SerializableApplyOptions[] = [
      {},
      { darkClass: 'dark' },
      { darkClass: false, attribute: 'data-theme' },
      { attribute: 'data-theme', attributeOnSystem: 'remove' },
      { lightClass: 'light', darkClass: 'dark-mode' },
      { colorScheme: true },
      { themeColor: { light: '#FFFCF5', dark: '#161B22' } },
    ]
    const valueMaps: Array<ValueMap | undefined> = [undefined, { system: 'auto' }]
    const defaults: ThemePreference[] = ['system', 'dark']
    let cases = 0
    for (const apply of applies) {
      for (const values of valueMaps) {
        const valid = (['light', 'dark', 'system'] as const).map((p) => toStored(p, values))
        const storedValues: Array<string | null> = [null, ...valid, 'sepia', '', 'AUTO']
        for (const def of defaults) {
          for (const stored of storedValues) {
            for (const dark of [false, true]) {
              stubSystem(dark)
              localStorage.clear()
              if (stored !== null) localStorage.setItem(KEY, stored)
              const options: ThemeScriptOptions = { key: KEY, default: def, values, apply }
              const label = JSON.stringify({ apply, values, def, stored, dark })
              expect(runScript(options), label).toEqual(runController(options))
              cases++
            }
          }
        }
      }
    }
    expect(cases).toBe(7 * 2 * 2 * 7 * 2)
  })

  it('does not throw and applies the default, like the controller, when localStorage throws', () => {
    stubSystem(true)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    for (const def of ['system', 'light', 'dark'] as const) {
      const options: ThemeScriptOptions = { key: KEY, default: def, apply: { attribute: 'data-theme', colorScheme: true } }
      expect(() => new Function(themeScript(options))()).not.toThrow()
      expect(runScript(options)).toEqual(runController(options))
    }
  })

  it('leaves the DOM as is when matchMedia is missing', () => {
    vi.stubGlobal('matchMedia', undefined)
    cleanDocument()
    expect(() => new Function(themeScript({ key: KEY, apply: { attribute: 'data-theme' } }))()).not.toThrow()
    expect(html().getAttributeNames()).toEqual([])
  })

  it('stays valid JavaScript with hostile strings', () => {
    const color = 'red\u2028\u2029'
    const options: ThemeScriptOptions = {
      key: 'a"b</script><script>alert(1)//',
      apply: { themeColor: { light: color, dark: color } },
    }
    const text = themeScript(options)
    expect(text).not.toMatch(/<\/script/i)
    expect(text).not.toContain('\u2028')
    expect(text).not.toContain('\u2029')
    expect(() => new Function(text)).not.toThrow()

    stubSystem(false)
    localStorage.setItem(options.key, 'dark')
    cleanDocument()
    new Function(text)()
    expect(html().classList.contains('dark')).toBe(true)
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(color)
  })

  it('throws a TypeError for target other than html', () => {
    expect(() => themeScript({ key: KEY, apply: { target: 'body' } as never })).toThrow(TypeError)
    expect(() => themeScript({ key: KEY, apply: { target: 'body' } as never })).toThrow(/target/)
    expect(() => themeScript({ key: KEY, apply: { target: () => document.body } as never })).toThrow(TypeError)
    expect(() => themeScript({ key: KEY, apply: { target: () => document.body } as never })).toThrow(/target/)
    expect(() => themeScript({ key: KEY, apply: { target: 'html' } })).not.toThrow()
  })

  it('creates the theme-color meta when missing and reuses an existing one', () => {
    stubSystem(true)
    const options: ThemeScriptOptions = { key: KEY, apply: { themeColor: { light: '#fff', dark: '#000' } } }

    cleanDocument()
    new Function(themeScript(options))()
    const created = document.head.querySelectorAll('meta[name="theme-color"]')
    expect(created).toHaveLength(1)
    expect(created[0].getAttribute('content')).toBe('#000')

    cleanDocument()
    const existing = document.createElement('meta')
    existing.setAttribute('name', 'theme-color')
    existing.setAttribute('content', '#123')
    document.head.appendChild(existing)
    new Function(themeScript(options))()
    const metas = document.querySelectorAll('meta[name="theme-color"]')
    expect(metas).toHaveLength(1)
    expect(metas[0]).toBe(existing)
    expect(existing.getAttribute('content')).toBe('#000')
  })

  it('is under 1024 bytes with every option set', () => {
    const text = themeScript({
      key: 'my-app:theme',
      default: 'dark',
      values: { light: 'light', dark: 'dark', system: 'auto' },
      apply: {
        target: 'html',
        darkClass: 'dark-mode',
        lightClass: 'light-mode',
        attribute: 'data-theme',
        attributeOnSystem: 'remove',
        colorScheme: true,
        themeColor: { light: '#FFFCF5', dark: '#161B22' },
      },
    })
    expect(new TextEncoder().encode(text).length).toBeLessThan(1024)
  })

  it('never writes to localStorage', () => {
    stubSystem(false)
    const set = vi.spyOn(Storage.prototype, 'setItem')
    for (const stored of [null, 'dark', 'sepia']) {
      localStorage.clear()
      if (stored !== null) localStorage.setItem(KEY, stored)
      set.mockClear()
      new Function(themeScript({ key: KEY, apply: { attribute: 'data-theme', colorScheme: true } }))()
      expect(set).not.toHaveBeenCalled()
    }
  })
})
