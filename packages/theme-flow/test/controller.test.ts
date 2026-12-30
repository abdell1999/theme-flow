import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createThemeController } from '../src/core/controller'
import { memoryStorage } from '../src/core/storage'
import type { ThemeState, ThemeStorage } from '../src/core/types'

const envMock = vi.hoisted(() => ({ extension: false }))
vi.mock('../src/core/env', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/core/env')>()
  return {
    ...actual,
    isExtensionPage: (loc?: { protocol: string }) => envMock.extension || actual.isExtensionPage(loc),
  }
})

const html = () => document.documentElement
const isDark = () => html().classList.contains('dark')

function fakeMedia(initial: boolean) {
  const listeners = new Set<(e: { matches: boolean }) => void>()
  const mql = {
    matches: initial,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_t: string, l: (e: { matches: boolean }) => void) => listeners.add(l),
    removeEventListener: (_t: string, l: (e: { matches: boolean }) => void) => listeners.delete(l),
  }
  const fn = vi.fn((_q: string) => mql as unknown as MediaQueryList)
  return {
    fn,
    mql,
    set(dark: boolean) {
      mql.matches = dark
      listeners.forEach((l) => l({ matches: dark }))
    },
    count: () => listeners.size,
  }
}

/** Storage whose get() answers only when `respond` is called. */
function slowStorage(value: string | null) {
  let respond!: () => void
  let fail!: (e: unknown) => void
  const pending = new Promise<string | null>((res, rej) => {
    respond = () => res(value)
    fail = rej
  })
  const watchers = new Set<(v: string | null | undefined) => void>()
  const storage: ThemeStorage<string> & { written: string[] } = {
    written: [],
    get: () => pending,
    set: async (v) => {
      storage.written.push(v)
    },
    watch(l) {
      watchers.add(l)
      return () => watchers.delete(l)
    },
  }
  return { storage, respond, fail, emit: (v: string | null) => watchers.forEach((l) => l(v)), watchers }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
  html().className = ''
  localStorage.clear()
  envMock.extension = false
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('createThemeController', () => {
  it('sin almacén: system, ready true y resuelto según matchMedia', async () => {
    const media = fakeMedia(true)
    const c = createThemeController({ matchMedia: media.fn })
    expect(media.fn).toHaveBeenCalledWith('(prefers-color-scheme: dark)')
    await c.ready
    expect(c.state).toEqual({ preference: 'system', resolved: 'dark', systemDark: true, ready: true })
    expect(isDark()).toBe(true)
    c.destroy()
  })

  it('change de matchMedia con system cambia resuelto, <html> y avisa', () => {
    const media = fakeMedia(false)
    const c = createThemeController({ matchMedia: media.fn })
    const listener = vi.fn()
    c.subscribe(listener)
    expect(isDark()).toBe(false)
    media.set(true)
    expect(c.state.resolved).toBe('dark')
    expect(isDark()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenLastCalledWith(c.state)
    c.destroy()
  })

  it('change de matchMedia con light no cambia el resuelto', () => {
    const media = fakeMedia(false)
    const c = createThemeController({ matchMedia: media.fn, storage: memoryStorage('light') })
    media.set(true)
    expect(c.state.resolved).toBe('light')
    expect(c.state.systemDark).toBe(true)
    expect(isDark()).toBe(false)
    c.destroy()
  })

  it('almacén con dark → preferencia dark tras ready', async () => {
    const c = createThemeController({ storage: memoryStorage('dark') })
    await c.ready
    expect(c.state.preference).toBe('dark')
    expect(c.state.ready).toBe(true)
    expect(isDark()).toBe(true)
  })

  it('almacén asíncrono con dark → preferencia dark tras ready y avisa', async () => {
    const s = slowStorage('dark')
    const onChange = vi.fn()
    const c = createThemeController({ storage: s.storage, onChange })
    expect(c.state.ready).toBe(false)
    expect(c.state.preference).toBe('system')
    s.respond()
    await c.ready
    expect(c.state).toMatchObject({ preference: 'dark', ready: true })
    expect(isDark()).toBe(true)
    expect(onChange).toHaveBeenCalled()
    const [state, previous] = onChange.mock.calls.at(-1)!
    expect(state).toBe(c.state)
    expect(previous.ready).toBe(false)
  })

  it('values mapea lectura y escritura', async () => {
    const storage = memoryStorage('auto')
    const c = createThemeController({ storage, values: { system: 'auto' }, default: 'light' })
    await c.ready
    expect(c.state.preference).toBe('system')
    await c.setPreference('dark')
    expect(storage.get()).toBe('dark')
    await c.setPreference('system')
    expect(storage.get()).toBe('auto')
  })

  it.each(['', 3, {}, 'DARK', 'auto'])('valor basura %j → default sin lanzar', async (raw) => {
    const storage = memoryStorage<unknown>(raw) as unknown as ThemeStorage<string>
    const c = createThemeController({ storage, default: 'light' })
    await c.ready
    expect(c.state.preference).toBe('light')
    expect(c.state.ready).toBe(true)
  })

  it('setPreference antes de que responda el almacén gana', async () => {
    const s = slowStorage('dark')
    const c = createThemeController({ storage: s.storage })
    await c.setPreference('light')
    s.respond()
    await c.ready
    expect(c.state.preference).toBe('light')
    expect(c.state.ready).toBe(true)
    expect(isDark()).toBe(false)
  })

  it('get que lanza o rechaza: ready resuelve igual', async () => {
    const throwing: ThemeStorage<string> = {
      get: () => {
        throw new Error('boom')
      },
      set: () => {},
    }
    const c1 = createThemeController({ storage: throwing, default: 'dark' })
    await c1.ready
    expect(c1.state).toMatchObject({ preference: 'dark', ready: true })

    const s = slowStorage('dark')
    const c2 = createThemeController({ storage: s.storage })
    s.fail(new Error('nope'))
    await c2.ready
    expect(c2.state).toMatchObject({ preference: 'system', ready: true })
  })

  it('sin matchMedia: systemDark false y no lanza', () => {
    vi.stubGlobal('matchMedia', undefined)
    const c = createThemeController()
    expect(c.state.systemDark).toBe(false)
    expect(() => c.refreshSystem()).not.toThrow()
    c.destroy()
  })

  it('localStorage que lanza + earlyCopy funciona sin copia', async () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    try {
      const s = slowStorage('dark')
      const c = createThemeController({ storage: s.storage, earlyCopy: 'k' })
      expect(c.state.preference).toBe('system')
      s.respond()
      await c.ready
      expect(c.state.preference).toBe('dark')
      await c.setPreference('light')
      expect(c.state.preference).toBe('light')
      expect(set).toHaveBeenCalled()
    } finally {
      get.mockRestore()
      set.mockRestore()
    }
  })

  it('earlyCopy aplica de forma síncrona al crear', async () => {
    localStorage.setItem('k', 'dark')
    const s = slowStorage('dark')
    const c = createThemeController({ storage: s.storage, earlyCopy: 'k' })
    expect(isDark()).toBe(true)
    expect(c.state.preference).toBe('dark')
    expect(c.state.ready).toBe(false)
    s.respond()
    await c.ready
    expect(c.state.preference).toBe('dark')
  })

  it('earlyCopy guarda la preferencia canónica, no el valor mapeado', async () => {
    const storage = memoryStorage('auto')
    const c = createThemeController({ storage, values: { system: 'auto' }, earlyCopy: 'k' })
    await c.setPreference('system')
    expect(localStorage.getItem('k')).toBe('system')
  })

  it('earlyCopy false no lee ni escribe la copia', async () => {
    localStorage.setItem('theme-flow:preference', 'dark')
    envMock.extension = true
    const s = slowStorage('light')
    const c = createThemeController({ storage: s.storage, earlyCopy: false })
    expect(c.state.preference).toBe('system')
    s.respond()
    await c.ready
    expect(localStorage.getItem('theme-flow:preference')).toBe('dark')
  })

  it('copia por defecto: en https no escribe theme-flow:preference', async () => {
    const s = slowStorage('dark')
    const c = createThemeController({ storage: s.storage })
    s.respond()
    await c.ready
    expect(c.state.preference).toBe('dark')
    expect(localStorage.getItem('theme-flow:preference')).toBeNull()
  })

  it('copia por defecto: en una página de extensión la lee y la escribe', async () => {
    envMock.extension = true
    localStorage.setItem('theme-flow:preference', 'light')
    const s = slowStorage('dark')
    const c = createThemeController({ storage: s.storage })
    expect(c.state.preference).toBe('light')
    s.respond()
    await c.ready
    expect(c.state.preference).toBe('dark')
    expect(localStorage.getItem('theme-flow:preference')).toBe('dark')
  })

  it('copia por defecto: con almacén síncrono no se activa ni en extensión', async () => {
    envMock.extension = true
    const c = createThemeController({ storage: memoryStorage('dark') })
    await c.setPreference('light')
    expect(localStorage.getItem('theme-flow:preference')).toBeNull()
  })

  it('watch del almacén: otro valor aplica y avisa; el mismo no avisa', async () => {
    const s = slowStorage('light')
    const c = createThemeController({ storage: s.storage, earlyCopy: 'k' })
    s.respond()
    await c.ready
    const listener = vi.fn()
    c.subscribe(listener)
    s.emit('dark')
    expect(c.state.preference).toBe('dark')
    expect(isDark()).toBe(true)
    expect(localStorage.getItem('k')).toBe('dark')
    expect(listener).toHaveBeenCalledTimes(1)
    s.emit('dark')
    expect(listener).toHaveBeenCalledTimes(1)
    s.emit(null)
    expect(c.state.preference).toBe('system')
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('toggle con system resuelto oscuro → light', async () => {
    const media = fakeMedia(true)
    const storage = memoryStorage()
    const c = createThemeController({ matchMedia: media.fn, storage })
    await c.toggle()
    expect(c.state.preference).toBe('light')
    expect(storage.get()).toBe('light')
    await c.toggle()
    expect(c.state.preference).toBe('dark')
  })

  it('toggle con revertToSystem vuelve a system cuando el destino es el tema del sistema', async () => {
    const media = fakeMedia(false)
    const storage = memoryStorage()
    const c = createThemeController({ matchMedia: media.fn, storage })
    await c.toggle({ revertToSystem: true })
    expect(c.state).toMatchObject({ preference: 'dark', resolved: 'dark' })
    await c.toggle({ revertToSystem: true })
    expect(c.state).toMatchObject({ preference: 'system', resolved: 'light' })
    expect(storage.get()).toBe('system')
  })

  it('toggle con revertToSystem y un tema fijo contrario al sistema vuelve a system', async () => {
    const media = fakeMedia(true)
    const c = createThemeController({ matchMedia: media.fn, storage: memoryStorage('light') })
    await c.toggle({ revertToSystem: true })
    expect(c.state).toMatchObject({ preference: 'system', resolved: 'dark' })
  })

  it('toggle sirve como manejador de eventos: el evento se ignora', async () => {
    const media = fakeMedia(false)
    const c = createThemeController({ matchMedia: media.fn, storage: memoryStorage('dark') })
    const handler: (e: MouseEvent) => void = c.toggle
    handler(new MouseEvent('click'))
    expect(c.state.preference).toBe('light')
  })

  it('apply: false no toca el DOM', async () => {
    const c = createThemeController({ apply: false, default: 'dark' })
    expect(isDark()).toBe(false)
    await c.setPreference('dark')
    expect(isDark()).toBe(false)
  })

  it('apply: fn se llama con el estado al crear y en cada cambio', async () => {
    const apply = vi.fn()
    const c = createThemeController({ apply, default: 'dark' })
    expect(apply).toHaveBeenCalledWith(c.state)
    await c.setPreference('light')
    expect(apply).toHaveBeenLastCalledWith(c.state)
    expect(isDark()).toBe(false)
  })

  it('apply con opciones usa applyTheme', () => {
    createThemeController({ apply: { attribute: 'data-theme', darkClass: false }, default: 'dark' })
    expect(html().getAttribute('data-theme')).toBe('dark')
    expect(isDark()).toBe(false)
    html().removeAttribute('data-theme')
  })

  it('state es un objeto nuevo y congelado tras cada cambio', async () => {
    const c = createThemeController()
    const s0 = c.state
    expect(Object.isFrozen(s0)).toBe(true)
    await c.setPreference('dark')
    const s1 = c.state
    expect(s1).not.toBe(s0)
    expect(Object.isFrozen(s1)).toBe(true)
    expect(s0.preference).toBe('system')
  })

  it('setPreference con el mismo valor no avisa', async () => {
    const c = createThemeController({ default: 'dark' })
    const listener = vi.fn()
    c.subscribe(listener)
    await c.setPreference('dark')
    expect(listener).not.toHaveBeenCalled()
  })

  it('subscribe devuelve una función que quita el listener', async () => {
    const c = createThemeController()
    const listener = vi.fn()
    const off = c.subscribe(listener)
    off()
    await c.setPreference('dark')
    expect(listener).not.toHaveBeenCalled()
  })

  it('refreshSystem relee la media query', () => {
    const media = fakeMedia(false)
    const c = createThemeController({ matchMedia: media.fn })
    media.mql.matches = true
    c.refreshSystem()
    expect(c.state.systemDark).toBe(true)
    expect(isDark()).toBe(true)
    c.destroy()
  })

  it('destroy quita las escuchas: change posterior no avisa', async () => {
    const media = fakeMedia(false)
    const s = slowStorage('light')
    const listener = vi.fn()
    const c = createThemeController({ matchMedia: media.fn, storage: s.storage })
    s.respond()
    await c.ready
    c.subscribe(listener)
    c.destroy()
    expect(media.count()).toBe(0)
    expect(s.watchers.size).toBe(0)
    media.set(true)
    s.emit('dark')
    expect(listener).not.toHaveBeenCalled()
    expect(() => c.destroy()).not.toThrow()
  })

  it('usa addListener si no hay addEventListener', () => {
    const listeners = new Set<(e: { matches: boolean }) => void>()
    const mql = {
      matches: false,
      addListener: (l: (e: { matches: boolean }) => void) => listeners.add(l),
      removeListener: (l: (e: { matches: boolean }) => void) => listeners.delete(l),
    }
    const c = createThemeController({ matchMedia: () => mql as unknown as MediaQueryList })
    mql.matches = true
    listeners.forEach((l) => l({ matches: true }))
    expect(c.state.resolved).toBe('dark')
    c.destroy()
    expect(listeners.size).toBe(0)
  })

  it('setPreference con set que rechaza: rechaza y el estado queda cambiado', async () => {
    const storage: ThemeStorage<string> = {
      get: () => 'light',
      set: () => Promise.reject(new Error('quota')),
    }
    const c = createThemeController({ storage })
    await expect(c.setPreference('dark')).rejects.toThrow('quota')
    expect(c.state.preference).toBe('dark')
  })

  it('no avisa al crear', async () => {
    const onChange = vi.fn()
    createThemeController({ onChange, storage: memoryStorage('dark') })
    await flush()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('un listener que lanza no rompe a los demás', async () => {
    const c = createThemeController()
    const good = vi.fn()
    c.subscribe(() => {
      throw new Error('bad listener')
    })
    c.subscribe(good)
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    await c.setPreference('dark')
    expect(good).toHaveBeenCalledTimes(1)
    errors.mockRestore()
  })

  it('el tipo de estado es ThemeState', () => {
    const c = createThemeController()
    const s: ThemeState = c.state
    expect(s.ready).toBe(true)
  })

  it('apply que lanza: no rompe la creación, commit ni el handler de media', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const media = fakeMedia(false)
      const apply = vi.fn(() => {
        throw new Error('apply boom')
      })
      const onChange = vi.fn()
      const listener = vi.fn()
      const storage = memoryStorage()
      let c!: ReturnType<typeof createThemeController>
      expect(() => {
        c = createThemeController({ apply, onChange, matchMedia: media.fn, storage })
      }).not.toThrow()
      c.subscribe(listener)
      await expect(c.setPreference('dark')).resolves.toBeUndefined()
      expect(c.state.preference).toBe('dark')
      expect(storage.get()).toBe('dark')
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(listener).toHaveBeenCalledTimes(1)
      await c.setPreference('system')
      expect(() => media.set(true)).not.toThrow()
      expect(c.state.resolved).toBe('dark')
      expect(listener).toHaveBeenCalledTimes(3)
      expect(errors).toHaveBeenCalled()
      c.destroy()
    } finally {
      errors.mockRestore()
    }
  })

  it('tras destroy, setPreference y toggle no hacen nada', async () => {
    const set = vi.fn()
    const apply = vi.fn()
    const onChange = vi.fn()
    const c = createThemeController({ storage: { get: () => null, set }, apply, onChange, earlyCopy: 'k' })
    const listener = vi.fn()
    c.subscribe(listener)
    c.destroy()
    apply.mockClear()
    await expect(c.setPreference('dark')).resolves.toBeUndefined()
    await expect(c.toggle()).resolves.toBeUndefined()
    expect(c.state.preference).toBe('system')
    expect(apply).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
    expect(listener).not.toHaveBeenCalled()
    expect(set).not.toHaveBeenCalled()
    expect(localStorage.getItem('k')).toBeNull()
  })

  it('refreshSystem tras destroy no aplica ni avisa', () => {
    const media = fakeMedia(false)
    const apply = vi.fn()
    const onChange = vi.fn()
    const c = createThemeController({ matchMedia: media.fn, apply, onChange })
    const listener = vi.fn()
    c.subscribe(listener)
    c.destroy()
    apply.mockClear()
    media.mql.matches = true
    c.refreshSystem()
    expect(c.state.systemDark).toBe(false)
    expect(apply).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
    expect(listener).not.toHaveBeenCalled()
  })

  it('watch con null o inválido vuelve a default y lo escribe en la copia', async () => {
    const s = slowStorage('dark')
    const c = createThemeController({ storage: s.storage, earlyCopy: 'k', default: 'light' })
    s.respond()
    await c.ready
    expect(localStorage.getItem('k')).toBe('dark')
    s.emit(null)
    expect(c.state.preference).toBe('light')
    expect(localStorage.getItem('k')).toBe('light')
    s.emit('dark')
    s.emit('nonsense')
    expect(c.state.preference).toBe('light')
    expect(localStorage.getItem('k')).toBe('light')
    c.destroy()
  })

  it('almacén vacío al arrancar conserva la preferencia copiada', async () => {
    localStorage.setItem('k', 'dark')
    const s = slowStorage(null)
    const c = createThemeController({ storage: s.storage, earlyCopy: 'k' })
    s.respond()
    await c.ready
    expect(c.state.preference).toBe('dark')
    expect(localStorage.getItem('k')).toBe('dark')
    c.destroy()
  })

  it('watch escribe la copia con un valor válido aunque el estado no cambie', async () => {
    const s = slowStorage('dark')
    const c = createThemeController({ storage: s.storage, earlyCopy: 'k' })
    s.respond()
    await c.ready
    localStorage.setItem('k', 'stale')
    s.emit('dark')
    expect(c.state.preference).toBe('dark')
    expect(localStorage.getItem('k')).toBe('dark')
    c.destroy()
  })
})
