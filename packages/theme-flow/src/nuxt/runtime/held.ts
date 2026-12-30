import type { ThemeController, ToggleOptions } from '../../core/controller'
import type { ThemePreference, ThemeState } from '../../core/types'
import { resolveTheme } from '../../core/values'

/** The state the server painted: it cannot read the visitor's storage nor the OS theme. */
export function serverState(preference: ThemePreference): ThemeState {
  return Object.freeze({ preference, resolved: resolveTheme(preference, false), systemDark: false, ready: false })
}

/** A controller that always reports `state` and does nothing else: what the server renders with. */
export function staticController(state: ThemeState): ThemeController {
  const done = Promise.resolve()
  return {
    state,
    ready: done,
    setPreference: () => done,
    toggle: () => done,
    refreshSystem() {},
    subscribe: () => () => {},
    destroy() {},
  }
}

/**
 * Wraps `real` so that, until `release()`, `state` is `held` (what the server painted) and
 * subscribers hear nothing, which keeps hydration matching the HTML. Actions go to `real` all along.
 * `release()` notifies once with `real.state`; from then on the wrapper follows `real`.
 */
export function heldController(real: ThemeController, held: ThemeState): { controller: ThemeController; release(): void } {
  let holding = true
  const listeners = new Set<(state: ThemeState) => void>()
  const notify = () => {
    const state = real.state
    for (const listener of [...listeners]) {
      try {
        listener(state)
      } catch (err) {
        console.error(err)
      }
    }
  }
  const unsubscribeReal = real.subscribe(() => {
    if (!holding) notify()
  })

  const controller: ThemeController = {
    get state() {
      return holding ? held : real.state
    },
    get ready() {
      return real.ready
    },
    setPreference: (pref) => real.setPreference(pref),
    toggle: (options?: ToggleOptions | Event) => real.toggle(options as ToggleOptions),
    refreshSystem: () => real.refreshSystem(),
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    destroy() {
      unsubscribeReal()
      listeners.clear()
      real.destroy()
    },
  }

  return {
    controller,
    release() {
      if (!holding) return
      holding = false
      notify()
    },
  }
}
