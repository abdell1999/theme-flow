import type { ResolvedTheme, ThemePreference, ValueMap } from './types'

const PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system']

export function resolveTheme(pref: ThemePreference, systemDark: boolean): ResolvedTheme {
  if (pref === 'system') return systemDark ? 'dark' : 'light'
  return pref
}

export function isThemePreference(v: unknown): v is ThemePreference {
  return typeof v === 'string' && (PREFERENCES as readonly string[]).includes(v)
}

export function toStored(pref: ThemePreference, map?: ValueMap): string {
  return map?.[pref] ?? pref
}

export function fromStored(raw: unknown, map?: ValueMap): ThemePreference | null {
  if (typeof raw !== 'string') return null
  for (const pref of PREFERENCES) {
    if (toStored(pref, map) === raw) return pref
  }
  return null
}
