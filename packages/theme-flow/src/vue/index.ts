import { computed, getCurrentScope, onScopeDispose, readonly, shallowRef, type Ref } from 'vue'
import type { ThemeController } from '../core/controller'
import type { ResolvedTheme, ThemePreference, ThemeState } from '../core/types'

export interface UseTheme {
  preference: Readonly<Ref<ThemePreference>>
  resolved: Readonly<Ref<ResolvedTheme>>
  systemDark: Readonly<Ref<boolean>>
  ready: Readonly<Ref<boolean>>
  setPreference: ThemeController['setPreference']
  toggle: ThemeController['toggle']
}

/**
 * Reactive view of a theme controller. Subscribes right away and unsubscribes when the current
 * component or effect scope is disposed; outside any scope the subscription lasts as long as the
 * controller.
 */
export function useTheme(controller: ThemeController): UseTheme {
  const state = shallowRef<ThemeState>(controller.state)
  const unsubscribe = controller.subscribe(() => {
    // Read fresh: a re-entrant change can leave the argument stale.
    state.value = controller.state
  })
  // A change between creating the ref and subscribing would otherwise be missed.
  state.value = controller.state
  if (getCurrentScope()) onScopeDispose(unsubscribe)

  return {
    preference: readonly(computed(() => state.value.preference)),
    resolved: readonly(computed(() => state.value.resolved)),
    systemDark: readonly(computed(() => state.value.systemDark)),
    ready: readonly(computed(() => state.value.ready)),
    setPreference: (pref) => controller.setPreference(pref),
    toggle: () => controller.toggle(),
  }
}
