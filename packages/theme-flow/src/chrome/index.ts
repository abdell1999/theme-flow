import type { ThemeStorage } from '../core/types'

export { isExtensionPage } from '../core/env'

/** The `api` you pass (e.g. WXT's `browser`), else the `browser` or `chrome` global, looked up at call time. */
function extensionApi(api?: unknown): any {
  if (api) return api
  try {
    const g = globalThis as any
    return g.browser ?? g.chrome
  } catch {
    return undefined
  }
}

/**
 * Theme storage backed by `storage.local` or `storage.sync` of a browser extension.
 * `watch` notifies other pages (popup, options, content scripts) when the value changes.
 * Never throws: on any failure `get` gives null, `set` does nothing and `watch` is a no-op.
 */
export function extensionStorage<T = string>(
  key: string,
  area: 'local' | 'sync' = 'local',
  api?: unknown,
): ThemeStorage<T> {
  return {
    async get() {
      try {
        const res = await extensionApi(api).storage[area].get(key)
        const v = res?.[key]
        return v === undefined ? null : (v as T)
      } catch {
        return null
      }
    },
    async set(value) {
      try {
        await extensionApi(api).storage[area].set({ [key]: value })
      } catch {
        // ignore
      }
    },
    watch(listener) {
      let onChanged: any
      try {
        onChanged = extensionApi(api)?.storage?.onChanged
      } catch {
        return () => {}
      }
      if (!onChanged?.addListener) return () => {}
      const handler = (changes: Record<string, { newValue?: T }>, areaName: string) => {
        if (areaName === area && changes && key in changes) listener(changes[key].newValue)
      }
      try {
        onChanged.addListener(handler)
      } catch {
        return () => {}
      }
      return () => {
        try {
          onChanged.removeListener(handler)
        } catch {
          // ignore
        }
      }
    },
  }
}
