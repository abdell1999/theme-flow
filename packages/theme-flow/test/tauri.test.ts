import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createThemeController, type ThemeController } from '../src/core/controller'
import type { ThemeStorage } from '../src/core/types'
import { tauriWindowTheme, type TauriThemeWindow } from '../src/tauri'

function fakeMedia(initial: boolean) {
  const listeners = new Set<(e: { matches: boolean }) => void>()
  const mql = {
    matches: initial,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_t: string, l: (e: { matches: boolean }) => void) => listeners.add(l),
    removeEventListener: (_t: string, l: (e: { matches: boolean }) => void) => listeners.delete(l),
  }
  return {
    fn: (_q: string) => mql as unknown as MediaQueryList,
    set(dark: boolean) {
      mql.matches = dark
      listeners.forEach((l) => l({ matches: dark }))
    },
  }
}

function fakeWindow(impl?: (theme: 'light' | 'dark' | null) => Promise<void>) {
  const calls: Array<'light' | 'dark' | null> = []
  const win: TauriThemeWindow = {
    setTheme: vi.fn((theme) => {
      calls.push(theme)
      return impl ? impl(theme) : Promise.resolve()
    }),
  }
  return { win, calls }
}

describe('tauriWindowTheme', () => {
  let media: ReturnType<typeof fakeMedia>
  let controller: ThemeController

  beforeEach(() => {
    media = fakeMedia(false)
    controller = createThemeController({ apply: false, matchMedia: media.fn })
  })
  afterEach(() => {
    controller.destroy()
    vi.restoreAllMocks()
  })

  it('applies the initial system preference as null', async () => {
    const { win, calls } = fakeWindow()
    const { applied } = tauriWindowTheme(controller, { window: win })
    await applied
    expect(calls).toEqual([null])
  })

  it('calls again only when the preference changes, not on system changes', async () => {
    const { win, calls } = fakeWindow()
    const { applied } = tauriWindowTheme(controller, { window: win })
    await applied
    await controller.setPreference('dark')
    await vi.waitFor(() => expect(calls).toEqual([null, 'dark']))
    media.set(true)
    media.set(false)
    await new Promise((r) => setTimeout(r, 0))
    expect(calls).toEqual([null, 'dark'])
  })

  it('refreshes the system theme after returning to system', async () => {
    await controller.setPreference('dark')
    const { win, calls } = fakeWindow()
    const refresh = vi.spyOn(controller, 'refreshSystem')
    const { applied } = tauriWindowTheme(controller, { window: win })
    await applied
    expect(refresh).not.toHaveBeenCalled()
    await controller.setPreference('system')
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1))
    expect(calls).toEqual(['dark', null])
  })

  it('serializes calls and skips stale intermediate preferences', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    let first = true
    const { win, calls } = fakeWindow(() => {
      if (first) {
        first = false
        return gate
      }
      return Promise.resolve()
    })
    const { applied } = tauriWindowTheme(controller, { window: win })
    await controller.setPreference('dark')
    await controller.setPreference('light')
    expect(calls).toEqual([null])
    release()
    await applied
    await vi.waitFor(() => expect(calls).toEqual([null, 'light']))
  })

  it('skips refreshSystem when the preference left system meanwhile', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const { win } = fakeWindow(() => gate)
    const refresh = vi.spyOn(controller, 'refreshSystem')
    const { applied } = tauriWindowTheme(controller, { window: win })
    await controller.setPreference('dark')
    release()
    await applied
    expect(refresh).not.toHaveBeenCalled()
  })

  it('resolves applied and logs when setTheme rejects', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { win } = fakeWindow(() => Promise.reject(new Error('boom')))
    const { applied } = tauriWindowTheme(controller, { window: win })
    await expect(applied).resolves.toBeUndefined()
    expect(err).toHaveBeenCalled()
  })

  it('resolves applied and logs when the default window cannot be loaded', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { applied } = tauriWindowTheme(controller)
    await expect(applied).resolves.toBeUndefined()
    expect(err).toHaveBeenCalled()
  })

  it('stop() prevents further calls and refreshes', async () => {
    const { win, calls } = fakeWindow()
    const refresh = vi.spyOn(controller, 'refreshSystem')
    const { applied, stop } = tauriWindowTheme(controller, { window: win })
    await applied
    refresh.mockClear()
    stop()
    await controller.setPreference('dark')
    await controller.setPreference('system')
    await new Promise((r) => setTimeout(r, 0))
    expect(calls).toEqual([null])
    expect(refresh).not.toHaveBeenCalled()
  })

  it('stop() right after creation prevents the first setTheme', async () => {
    const { win, calls } = fakeWindow()
    const { applied, stop } = tauriWindowTheme(controller, { window: win })
    stop()
    await applied
    expect(calls).toEqual([])
  })

  it('stop() during an in-flight setTheme(null) prevents refreshSystem', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const { win, calls } = fakeWindow(() => gate)
    const refresh = vi.spyOn(controller, 'refreshSystem')
    const { applied, stop } = tauriWindowTheme(controller, { window: win })
    await vi.waitFor(() => expect(calls).toEqual([null]))
    stop()
    release()
    await applied
    expect(refresh).not.toHaveBeenCalled()
  })

  it('applied waits for an async store before resolving', async () => {
    let answer!: (v: string | null) => void
    const storage: ThemeStorage<string> = {
      get: () => new Promise<string | null>((r) => (answer = r)),
      set: async () => {},
    }
    const c = createThemeController({ apply: false, matchMedia: media.fn, storage })
    const { win, calls } = fakeWindow(async (theme) => {
      if (theme === null) setTimeout(() => answer('dark'), 0)
    })
    const { applied } = tauriWindowTheme(c, { window: win })
    await applied
    expect(calls).toEqual([null, 'dark'])
    c.destroy()
  })

  it('applied resolves and logs once if refreshSystem throws', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(controller, 'refreshSystem').mockImplementation(() => {
      throw new Error('x')
    })
    const { win } = fakeWindow()
    const { applied } = tauriWindowTheme(controller, { window: win })
    await expect(applied).resolves.toBeUndefined()
    expect(err).toHaveBeenCalledTimes(1)
  })
})
