import { afterEach, describe, expect, it, vi } from 'vitest'
import { fieldStorage, localStorageStorage, memoryStorage } from '../src/core/storage'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('memoryStorage', () => {
  it('avisa a los watch en cada set', () => {
    const s = memoryStorage<string>()
    const fn = vi.fn()
    const off = s.watch!(fn)
    s.set('dark')
    s.set('dark')
    expect(fn).toHaveBeenCalledTimes(2)
    expect(s.get()).toBe('dark')
    off()
    s.set('light')
    expect(fn).toHaveBeenCalledTimes(2)
  })
  it('valor inicial y null sin él', () => {
    expect(memoryStorage().get()).toBeNull()
    expect(memoryStorage('x').get()).toBe('x')
  })
})

describe('localStorageStorage', () => {
  it('set escribe en localStorage', () => {
    const s = localStorageStorage('k')
    s.set('dark')
    expect(localStorage.getItem('k')).toBe('dark')
    expect(s.get()).toBe('dark')
  })
  it('watch recibe el evento storage de su clave, no de otras', () => {
    const s = localStorageStorage('k')
    const fn = vi.fn()
    const off = s.watch!(fn)
    window.dispatchEvent(new StorageEvent('storage', { key: 'k', newValue: 'light' }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: 'dark' }))
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith('light')
    off()
    window.dispatchEvent(new StorageEvent('storage', { key: 'k', newValue: 'dark' }))
    expect(fn).toHaveBeenCalledTimes(1)
  })
  it('con localStorage que lanza: get() null y set() no lanza', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const s = localStorageStorage('k')
    expect(s.get()).toBeNull()
    expect(() => s.set('dark')).not.toThrow()
  })
})

describe('fieldStorage', () => {
  it('get lee el campo', async () => {
    const s = fieldStorage(memoryStorage<Record<string, unknown>>({ theme: 'dark', other: 1 }), 'theme')
    expect(await s.get()).toBe('dark')
  })
  it('set conserva los demás campos', async () => {
    const base = memoryStorage<Record<string, unknown>>({ theme: 'dark', other: 1 })
    await fieldStorage(base, 'theme').set('light')
    expect(base.get()).toEqual({ theme: 'light', other: 1 })
  })
  it('defaults solo al crear el objeto', async () => {
    const empty = memoryStorage<Record<string, unknown>>()
    await fieldStorage(empty, 'theme', { defaults: { other: 2 } }).set('light')
    expect(empty.get()).toEqual({ other: 2, theme: 'light' })

    const existing = memoryStorage<Record<string, unknown>>({ a: 1 })
    await fieldStorage(existing, 'theme', { defaults: { other: 2 } }).set('light')
    expect(existing.get()).toEqual({ a: 1, theme: 'light' })
  })
  it('watch no avisa si cambia solo otro campo', async () => {
    const base = memoryStorage<Record<string, unknown>>({ theme: 'dark', other: 1 })
    const s = fieldStorage(base, 'theme')
    const fn = vi.fn()
    s.watch!(fn)
    await Promise.resolve()
    await Promise.resolve()
    base.set({ theme: 'dark', other: 2 })
    expect(fn).not.toHaveBeenCalled()
    base.set({ theme: 'light', other: 2 })
    expect(fn).toHaveBeenCalledWith('light')
  })
  it('acepta un almacén tipado con interface y comprueba el nombre del campo', async () => {
    interface UserSettings {
      theme: string
      enabled: boolean
    }
    const base = memoryStorage<UserSettings>({ theme: 'dark', enabled: true })
    const s = fieldStorage(base, 'theme', { defaults: { enabled: false } })
    expect(await s.get()).toBe('dark')
    await s.set('light')
    expect(base.get()).toEqual({ theme: 'light', enabled: true })
    // @ts-expect-error 'them' no es un campo de UserSettings
    fieldStorage(base, 'them')
  })
  it('sin watch en el almacén base, no expone watch', () => {
    expect(fieldStorage({ get: () => null, set: () => {} }, 'theme').watch).toBeUndefined()
  })
})
