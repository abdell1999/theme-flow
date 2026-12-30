import { describe, expect, it, vi } from 'vitest'
import { createThemeController, memoryStorage, type ThemeState } from '../../src'
import { heldController } from '../../src/nuxt/runtime/held'

const server: ThemeState = Object.freeze({ preference: 'system', resolved: 'light', systemDark: false, ready: false })

function real() {
  return createThemeController({ storage: memoryStorage('dark'), apply: false, matchMedia: () => ({ matches: false }) as MediaQueryList })
}

describe('heldController', () => {
  it('holds state and notifications until release', async () => {
    const ctl = real()
    await ctl.ready
    const held = heldController(ctl, server)
    const listener = vi.fn()
    held.controller.subscribe(listener)
    expect(ctl.state.resolved).toBe('dark')
    expect(held.controller.state).toBe(server)
    held.release()
    expect(held.controller.state).toBe(ctl.state)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith(ctl.state)
    held.release()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('forwards setPreference while held', async () => {
    const ctl = real()
    const held = heldController(ctl, server)
    const listener = vi.fn()
    held.controller.subscribe(listener)
    await held.controller.setPreference('light')
    expect(ctl.state.preference).toBe('light')
    expect(held.controller.state).toBe(server)
    expect(listener).not.toHaveBeenCalled()
    await held.controller.toggle()
    expect(ctl.state.resolved).toBe('dark')
    expect(held.controller.state).toBe(server)
  })

  it('forwards the toggle options', async () => {
    const ctl = real()
    const held = heldController(ctl, server)
    await held.controller.toggle({ revertToSystem: true })
    expect(ctl.state.preference).toBe('system')
  })

  it('after release, follows the real controller', async () => {
    const ctl = real()
    await ctl.ready
    const held = heldController(ctl, server)
    const listener = vi.fn()
    const unsubscribe = held.controller.subscribe(listener)
    held.release()
    listener.mockClear()
    await held.controller.setPreference('light')
    expect(held.controller.state).toBe(ctl.state)
    expect(held.controller.state.resolved).toBe('light')
    expect(listener).toHaveBeenCalledWith(ctl.state)
    unsubscribe()
    listener.mockClear()
    await held.controller.setPreference('dark')
    expect(listener).not.toHaveBeenCalled()
    expect(held.controller.ready).toBe(ctl.ready)
  })
})
