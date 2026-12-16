import { afterEach, describe, expect, it, vi } from 'vitest'
import { extensionStorage, isExtensionPage } from '../src/chrome'

function fakeApi(data: Record<string, unknown> = {}) {
  const listeners: Array<(c: any, a: string) => void> = []
  const area = () => ({
    get: vi.fn(async (k: string) => (k in data ? { [k]: data[k] } : {})),
    set: vi.fn(async () => {}),
  })
  return {
    listeners,
    storage: {
      local: area(),
      sync: area(),
      onChanged: {
        addListener: vi.fn((l) => listeners.push(l)),
        removeListener: vi.fn((l) => {
          listeners.splice(listeners.indexOf(l), 1)
        }),
      },
    },
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('extensionStorage', () => {
  it('reexporta isExtensionPage', () => {
    expect(typeof isExtensionPage).toBe('function')
  })

  it('get devuelve el valor o null', async () => {
    const api = fakeApi({ theme: 'dark' })
    expect(await extensionStorage('theme', 'local', api).get()).toBe('dark')
    expect(await extensionStorage('otra', 'local', api).get()).toBeNull()
  })

  it('get devuelve null si rechaza', async () => {
    const api = fakeApi()
    api.storage.local.get.mockRejectedValue(new Error('x'))
    expect(await extensionStorage('theme', 'local', api).get()).toBeNull()
  })

  it('set escribe en el area indicada', async () => {
    const api = fakeApi()
    await extensionStorage('theme', 'sync', api).set('dark')
    expect(api.storage.sync.set).toHaveBeenCalledWith({ theme: 'dark' })
    await extensionStorage('theme', undefined, api).set('light')
    expect(api.storage.local.set).toHaveBeenCalledWith({ theme: 'light' })
  })

  it('set no lanza si falla', async () => {
    const api = fakeApi()
    api.storage.local.set.mockRejectedValue(new Error('x'))
    await expect(extensionStorage('theme', 'local', api).set('dark')).resolves.toBeUndefined()
  })

  it('watch avisa solo de la clave y el area', () => {
    const api = fakeApi()
    const fn = vi.fn()
    const off = extensionStorage('theme', 'sync', api).watch!(fn)
    api.listeners[0]({ theme: { newValue: 'dark' } }, 'sync')
    expect(fn).toHaveBeenCalledWith('dark')
    api.listeners[0]({ theme: { newValue: 'light' } }, 'local')
    api.listeners[0]({ otra: { newValue: 'light' } }, 'sync')
    expect(fn).toHaveBeenCalledTimes(1)
    off()
    expect(api.storage.onChanged.removeListener).toHaveBeenCalledTimes(1)
  })

  it('sin api ni globales no falla', async () => {
    vi.stubGlobal('browser', undefined)
    vi.stubGlobal('chrome', undefined)
    const s = extensionStorage('theme')
    expect(await s.get()).toBeNull()
    await expect(s.set('dark')).resolves.toBeUndefined()
    const off = s.watch!(() => {})
    expect(() => off()).not.toThrow()
  })

  it('usa chrome global si no se pasa api', async () => {
    vi.stubGlobal('browser', undefined)
    vi.stubGlobal('chrome', fakeApi({ theme: 'light' }))
    expect(await extensionStorage('theme').get()).toBe('light')
  })
})
