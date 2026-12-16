import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyTheme } from '../src/core/apply'
import type { ResolvedTheme, ThemePreference, ThemeState } from '../src/core/types'

const st = (resolved: ResolvedTheme, preference: ThemePreference = resolved): ThemeState => ({
  preference,
  resolved,
  systemDark: resolved === 'dark',
  ready: true,
})

beforeEach(() => {
  document.documentElement.className = ''
  document.documentElement.removeAttribute('style')
  document.documentElement.removeAttribute('data-theme')
  document.body.className = ''
  document.head.innerHTML = ''
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('applyTheme', () => {
  it('por defecto pone la clase dark en html solo en oscuro', () => {
    applyTheme(st('dark'))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    applyTheme(st('light'))
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('body con clases dark y light, nunca las dos', () => {
    const o = { target: 'body' as const, darkClass: 'dark-theme', lightClass: 'light-theme' }
    applyTheme(st('dark'), o)
    expect(document.body.className).toBe('dark-theme')
    applyTheme(st('light'), o)
    expect(document.body.className).toBe('light-theme')
    applyTheme(st('dark'), o)
    expect(document.body.className).toBe('dark-theme')
  })

  it('una clase en false no se toca', () => {
    document.documentElement.classList.add('dark')
    applyTheme(st('light'), { darkClass: false })
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('atributo con preferencia system escribe el resuelto', () => {
    applyTheme(st('dark', 'system'), { attribute: 'data-theme' })
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('attributeOnSystem remove quita el atributo con system', () => {
    document.documentElement.setAttribute('data-theme', 'light')
    applyTheme(st('dark', 'system'), { attribute: 'data-theme', attributeOnSystem: 'remove' })
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })

  it('atributo con preferencia explícita escribe la preferencia', () => {
    applyTheme(st('light', 'light'), { attribute: 'data-theme', attributeOnSystem: 'remove' })
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it('colorScheme', () => {
    applyTheme(st('dark'), { colorScheme: true })
    expect(document.documentElement.style.colorScheme).toBe('dark')
    applyTheme(st('light'), { colorScheme: true })
    expect(document.documentElement.style.colorScheme).toBe('light')
  })

  it('themeColor crea la meta y la reutiliza', () => {
    const themeColor = { light: '#ffffff', dark: '#1e1e1e' }
    applyTheme(st('dark'), { themeColor })
    const metas = document.head.querySelectorAll('meta[name="theme-color"]')
    expect(metas).toHaveLength(1)
    expect(metas[0].getAttribute('content')).toBe('#1e1e1e')
    applyTheme(st('light'), { themeColor })
    const after = document.head.querySelectorAll('meta[name="theme-color"]')
    expect(after).toHaveLength(1)
    expect(after[0]).toBe(metas[0])
    expect(after[0].getAttribute('content')).toBe('#ffffff')
  })

  it('themeColor reutiliza una meta existente', () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000">'
    applyTheme(st('light'), { themeColor: { light: '#fff', dark: '#111' } })
    const metas = document.head.querySelectorAll('meta[name="theme-color"]')
    expect(metas).toHaveLength(1)
    expect(metas[0].getAttribute('content')).toBe('#fff')
  })

  it('target con un elemento suelto', () => {
    const el = document.createElement('div')
    applyTheme(st('dark'), { target: el })
    expect(el.classList.contains('dark')).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('target función se evalúa en cada llamada', () => {
    const a = document.createElement('div')
    const b = document.createElement('div')
    let cur = a
    const o = { target: () => cur }
    applyTheme(st('dark'), o)
    cur = b
    applyTheme(st('dark'), o)
    expect(a.classList.contains('dark')).toBe(true)
    expect(b.classList.contains('dark')).toBe(true)
  })

  it('target que resuelve a null no lanza ni toca html, pero sí aplica colorScheme y themeColor', () => {
    expect(() =>
      applyTheme(st('dark'), {
        target: () => null,
        attribute: 'data-theme',
        colorScheme: true,
        themeColor: { light: '#fff', dark: '#111' },
      }),
    ).not.toThrow()
    expect(document.documentElement.className).toBe('')
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#111')
  })

  it('target función que devuelve un elemento recibe la clase', () => {
    const el = document.createElement('section')
    applyTheme(st('dark'), { target: () => el })
    expect(el.classList.contains('dark')).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('sin document global no lanza', () => {
    vi.stubGlobal('document', undefined)
    expect(typeof document).toBe('undefined')
    expect(() => applyTheme(st('dark'))).not.toThrow()
  })
})
