import {
  computed,
  getCurrentScope,
  inject,
  onScopeDispose,
  readonly,
  shallowRef,
  type App,
  type InjectionKey,
  type Ref,
} from 'vue'
import type { ThemeController, ToggleOptions } from '../core/controller'
import type { ResolvedTheme, ThemePreference, ThemeState } from '../core/types'

export interface UseTheme {
  preference: Readonly<Ref<ThemePreference>>
  resolved: Readonly<Ref<ResolvedTheme>>
  systemDark: Readonly<Ref<boolean>>
  ready: Readonly<Ref<boolean>>
  setPreference: ThemeController['setPreference']
  toggle: ThemeController['toggle']
}

export const THEME_KEY: InjectionKey<ThemeController> = Symbol('theme-flow')

/** Makes `controller` available to `useTheme()` calls without an argument in the whole app. */
export function provideTheme(app: App, controller: ThemeController): void {
  app.provide(THEME_KEY, controller)
}

/**
 * Reactive view of a theme controller. Subscribes right away and unsubscribes when the current
 * component or effect scope is disposed; outside any scope the subscription lasts as long as the
 * controller. Without an argument it uses the controller given to `provideTheme`.
 */
export function useTheme(controller?: ThemeController): UseTheme {
  const ctl = controller ?? inject(THEME_KEY, undefined)
  if (!ctl) {
    throw new Error(
      'theme-flow: no theme controller provided. Call provideTheme(app, controller) or pass one to useTheme().' +
        ' If you did, useTheme() must be called inside setup() or app.runWithContext().',
    )
  }
  return bind(ctl)
}

function bind(controller: ThemeController): UseTheme {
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
    toggle: (options?: ToggleOptions | Event) => controller.toggle(options as ToggleOptions),
  }
}
