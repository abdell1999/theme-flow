import { afterEach, describe, expect, it, vi } from 'vitest'
import { isExtensionPage, readLocal, writeLocal } from '../src/core/env'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('isExtensionPage', () => {
  it('detecta los protocolos de extensión', () => {
    expect(isExtensionPage({ protocol: 'chrome-extension:' })).toBe(true)
    expect(isExtensionPage({ protocol: 'moz-extension:' })).toBe(true)
    expect(isExtensionPage({ protocol: 'safari-web-extension:' })).toBe(true)
  })
  it('false para páginas normales', () => {
    expect(isExtensionPage({ protocol: 'https:' })).toBe(false)
  })
})

describe('readLocal / writeLocal', () => {
  it('leen y escriben', () => {
    writeLocal('env-k', 'v')
    expect(readLocal('env-k')).toBe('v')
    expect(readLocal('env-missing')).toBeNull()
  })
  it('tragan excepciones', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(readLocal('k')).toBeNull()
    expect(() => writeLocal('k', 'v')).not.toThrow()
  })
  it('sin localStorage devuelven null y no hacen nada', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(readLocal('k')).toBeNull()
    expect(() => writeLocal('k', 'v')).not.toThrow()
  })
})
