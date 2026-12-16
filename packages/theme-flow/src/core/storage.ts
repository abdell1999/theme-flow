import { readLocal, writeLocal } from './env'
import type { ThemeStorage } from './types'

/** In-memory storage. Notifies watchers on every set. */
export function memoryStorage<T = string>(initial?: T): ThemeStorage<T> {
  let value: T | null = initial === undefined ? null : initial
  const listeners = new Set<(value: T | null | undefined) => void>()
  return {
    get: () => value,
    set(v) {
      value = v
      listeners.forEach((l) => l(v))
    },
    watch(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** localStorage under `key`. Watches the `storage` event (other tabs/windows). */
export function localStorageStorage(key: string): ThemeStorage<string> {
  return {
    get: () => readLocal(key),
    set: (value) => writeLocal(key, value),
    watch(listener) {
      if (typeof window === 'undefined') return () => {}
      const handler = (e: StorageEvent) => {
        if (e.key === key) listener(e.newValue)
      }
      window.addEventListener('storage', handler)
      return () => window.removeEventListener('storage', handler)
    },
  }
}

/**
 * One string field of an object storage. Other fields are kept on write.
 *
 * `options.defaults` is written along with the field only when the object does not exist yet;
 * an existing object is never filled in with defaults, and `get()` and `watch` are unaffected.
 * `watch` only fires when the field itself changes.
 */
export function fieldStorage<S extends object = Record<string, unknown>>(
  storage: ThemeStorage<S>,
  // A store with no usable type (S inferred as `object`) accepts any field name.
  field: object extends S ? string : keyof S & string,
  options?: { defaults?: Partial<S> },
): ThemeStorage<string> {
  const pick = (obj: unknown): string | null => {
    const v = obj && typeof obj === 'object' ? (obj as Record<string, unknown>)[field] : null
    return typeof v === 'string' ? v : null
  }
  const result: ThemeStorage<string> = {
    async get() {
      try {
        return pick(await storage.get())
      } catch {
        return null
      }
    },
    async set(value) {
      try {
        const current = await storage.get()
        const obj = current && typeof current === 'object' ? current : { ...options?.defaults }
        await storage.set({ ...obj, [field]: value } as S)
      } catch {
        // ignore
      }
    },
  }
  if (storage.watch) {
    result.watch = (listener) => {
      let prev: string | null = null
      let seeded = false
      Promise.resolve()
        .then(() => storage.get())
        .then((obj) => {
          if (!seeded) prev = pick(obj)
        })
        .catch(() => {})
      return storage.watch!((obj) => {
        seeded = true
        const next = pick(obj)
        if (next === prev) return
        prev = next
        listener(next)
      })
    }
  }
  return result
}
