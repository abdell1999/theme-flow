import { applyTheme, type ApplyOptions } from './apply'
import { isExtensionPage, readLocal, writeLocal } from './env'
import type { ThemePreference, ThemeState, ThemeStorage, ValueMap } from './types'
import { fromStored, isThemePreference, resolveTheme, toStored } from './values'

export interface ThemeControllerOptions {
  /** Where the preference lives. Without one, the preference only lasts while the page is open. */
  storage?: ThemeStorage<string>
  /** Preference used when the storage has nothing valid. Default `'system'`. */
  default?: ThemePreference
  /** Values stored for each preference, when the app already uses other strings. */
  values?: ValueMap
  /**
   * localStorage key with a synchronous copy of the preference, read before the first paint.
   * Default: `'theme-flow:preference'` on extension pages with an asynchronous storage, off elsewhere.
   * `false` turns it off.
   */
  earlyCopy?: string | false
  /** How the theme reaches the page: options for `applyTheme`, your own function, or `false` to do nothing. */
  apply?: ApplyOptions | ((state: ThemeState) => void) | false
  /** Called on every state change (not on creation). */
  onChange?: (state: ThemeState, previous: ThemeState) => void
  /** Replacement for `window.matchMedia`. */
  matchMedia?: (query: string) => MediaQueryList
}

export interface ToggleOptions {
  /** Go back to `system` when the new theme is the one the system prefers. Default `false`. */
  revertToSystem?: boolean
}

export interface ThemeController {
  /** Current state. A new frozen object on every change. */
  readonly state: ThemeState
  /** Resolves once the storage has answered (or failed). */
  readonly ready: Promise<void>
  setPreference(pref: ThemePreference): Promise<void>
  /** Sets the opposite of the resolved theme. */
  toggle(options?: ToggleOptions): Promise<void>
  /** As an event handler (`@click="toggle"`): the event is ignored. */
  toggle(event: Event): Promise<void>
  /** Reads `prefers-color-scheme` again. */
  refreshSystem(): void
  subscribe(listener: (state: ThemeState) => void): () => void
  /** Removes the media query and storage listeners. */
  destroy(): void
}

const QUERY = '(prefers-color-scheme: dark)'
const DEFAULT_EARLY_KEY = 'theme-flow:preference'

type MediaListener = (e: { matches?: boolean }) => void
interface LegacyMediaQueryList {
  matches?: boolean
  addEventListener?: (type: 'change', l: MediaListener) => void
  removeEventListener?: (type: 'change', l: MediaListener) => void
  addListener?: (l: MediaListener) => void
  removeListener?: (l: MediaListener) => void
}

function isPromiseLike(v: unknown): v is PromiseLike<unknown> {
  return !!v && (typeof v === 'object' || typeof v === 'function') && typeof (v as PromiseLike<unknown>).then === 'function'
}

function defaultMatchMedia(): ((query: string) => MediaQueryList) | undefined {
  const mm = typeof globalThis === 'undefined' ? undefined : (globalThis as { matchMedia?: unknown }).matchMedia
  return typeof mm === 'function' ? (mm as (q: string) => MediaQueryList).bind(globalThis) : undefined
}

function sameState(a: ThemeState, b: ThemeState): boolean {
  return a.preference === b.preference && a.resolved === b.resolved && a.systemDark === b.systemDark && a.ready === b.ready
}

export function createThemeController(options: ThemeControllerOptions = {}): ThemeController {
  const { storage, values, onChange, apply } = options
  const fallback: ThemePreference = options.default ?? 'system'
  const listeners = new Set<(state: ThemeState) => void>()
  const cleanups: Array<() => void> = []
  let destroyed = false
  /** Set once the user or the storage watcher gave a newer preference than the pending `get`. */
  let superseded = false

  // System preference.
  let mql: LegacyMediaQueryList | undefined
  try {
    mql = (options.matchMedia ?? defaultMatchMedia())?.(QUERY) as LegacyMediaQueryList | undefined
  } catch {
    mql = undefined
  }

  // First read of the storage: synchronous answer or pending promise.
  let pending: PromiseLike<unknown> | undefined
  let syncAnswer: ThemePreference | null = null
  let readyNow = true
  if (storage) {
    try {
      const raw = storage.get()
      if (isPromiseLike(raw)) {
        pending = raw
        readyNow = false
      } else {
        syncAnswer = fromStored(raw, values)
      }
    } catch {
      // a store that throws counts as an empty answer
    }
  }

  const copyKey =
    options.earlyCopy === false
      ? null
      : typeof options.earlyCopy === 'string'
        ? options.earlyCopy
        : pending && isExtensionPage()
          ? DEFAULT_EARLY_KEY
          : null
  const writeCopy = (pref: ThemePreference) => {
    if (copyKey) writeLocal(copyKey, pref)
  }

  const early = copyKey ? readLocal(copyKey) : null
  const initial: ThemePreference = syncAnswer ?? (isThemePreference(early) ? early : fallback)
  if (syncAnswer) writeCopy(syncAnswer)

  const make = (preference: ThemePreference, systemDark: boolean, ready: boolean): ThemeState =>
    Object.freeze({ preference, resolved: resolveTheme(preference, systemDark), systemDark, ready })

  let state = make(initial, !!mql?.matches, readyNow)

  const report = (fn: () => void) => {
    try {
      fn()
    } catch (err) {
      console.error(err)
    }
  }

  /** Applies the current state. A throwing `apply` is reported, never propagated. */
  const runApply = () => {
    if (apply === false) return
    const current = state
    report(() => {
      if (typeof apply === 'function') apply(current)
      else applyTheme(current, apply)
    })
  }

  /** Moves to a new state if anything changed: apply, then notify. Returns whether it changed. Does nothing once destroyed. */
  const commit = (patch: Partial<Pick<ThemeState, 'preference' | 'systemDark' | 'ready'>>): boolean => {
    if (destroyed) return false
    const next = make(patch.preference ?? state.preference, patch.systemDark ?? state.systemDark, patch.ready ?? state.ready)
    if (sameState(next, state)) return false
    const previous = state
    state = next
    runApply()
    if (onChange) report(() => onChange(next, previous))
    for (const listener of [...listeners]) report(() => listener(next))
    return true
  }

  runApply()

  // Live system changes.
  if (mql) {
    const list = mql
    const handler: MediaListener = (e) => {
      commit({ systemDark: typeof e?.matches === 'boolean' ? e.matches : !!list.matches })
    }
    try {
      if (typeof list.addEventListener === 'function') {
        list.addEventListener('change', handler)
        cleanups.push(() => list.removeEventListener?.('change', handler))
      } else if (typeof list.addListener === 'function') {
        list.addListener(handler)
        cleanups.push(() => list.removeListener?.(handler))
      }
    } catch {
      // no live updates; refreshSystem still works
    }
  }

  // Changes from other pages or windows.
  if (storage?.watch) {
    try {
      const stop = storage.watch((raw) => {
        if (destroyed) return
        superseded = true
        // A cleared or invalid value falls back to `default`, in the copy too.
        const pref = fromStored(raw, values) ?? fallback
        commit({ preference: pref })
        writeCopy(pref)
      })
      if (typeof stop === 'function') cleanups.push(stop)
    } catch {
      // storage without working watch
    }
  }

  let ready: Promise<void> = Promise.resolve()
  if (pending) {
    const answer = pending
    ready = new Promise<void>((resolve) => {
      Promise.resolve()
        .then(() => answer)
        .then(
          (raw) => {
            if (destroyed) return
            const pref = superseded ? null : fromStored(raw, values)
            if (pref) {
              commit({ preference: pref, ready: true })
              writeCopy(pref)
            } else {
              commit({ ready: true })
            }
          },
          () => {
            if (!destroyed) commit({ ready: true })
          },
        )
        .then(resolve, resolve)
    })
  }

  const setPreference = async (pref: ThemePreference): Promise<void> => {
    if (destroyed) return
    superseded = true
    commit({ preference: pref })
    writeCopy(pref)
    if (storage) await storage.set(toStored(pref, values))
  }

  return {
    get state() {
      return state
    },
    ready,
    setPreference,
    toggle(options?: ToggleOptions | Event) {
      const next = state.resolved === 'dark' ? 'light' : 'dark'
      const revert = !!options && 'revertToSystem' in options && options.revertToSystem === true
      return setPreference(revert && next === (state.systemDark ? 'dark' : 'light') ? 'system' : next)
    },
    refreshSystem() {
      if (mql) commit({ systemDark: !!mql.matches })
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      for (const cleanup of cleanups.splice(0)) {
        try {
          cleanup()
        } catch {
          // ignore
        }
      }
      listeners.clear()
    },
  }
}
