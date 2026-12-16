import { useSyncExternalStore } from 'react'
import type { ThemeController } from '../core/controller'
import type { ThemeState } from '../core/types'

export type UseTheme = ThemeState & {
  setPreference: ThemeController['setPreference']
  toggle: ThemeController['toggle']
}

/**
 * Current theme state, re-rendering when it changes. `controller.state` keeps the same identity
 * between changes, so it is a valid snapshot. For client-rendered apps: the server snapshot is the
 * controller's own state, which can differ from the client's after hydration.
 */
export function useTheme(controller: ThemeController): UseTheme {
  const state = useSyncExternalStore(
    controller.subscribe,
    () => controller.state,
    () => controller.state,
  )
  return { ...state, setPreference: controller.setPreference, toggle: controller.toggle }
}
