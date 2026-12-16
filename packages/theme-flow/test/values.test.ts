import { describe, expect, it } from 'vitest'
import { fromStored, isThemePreference, resolveTheme, toStored } from '../src/core/values'

describe('values', () => {
  it('resolveTheme', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
  it('toStored', () => {
    expect(toStored('system', { system: 'auto' })).toBe('auto')
    expect(toStored('dark')).toBe('dark')
  })
  it('fromStored', () => {
    expect(fromStored('auto', { system: 'auto' })).toBe('system')
    expect(fromStored('system', { system: 'auto' })).toBeNull()
    expect(fromStored('auto')).toBeNull()
    expect(fromStored('dark')).toBe('dark')
    for (const bad of ['', 3, null, undefined, {}, 'DARK']) expect(fromStored(bad)).toBeNull()
  })
  it('isThemePreference', () => {
    expect(isThemePreference('light')).toBe(true)
    expect(isThemePreference('x')).toBe(false)
  })
})
