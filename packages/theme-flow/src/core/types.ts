export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export interface ThemeState {
  preference: ThemePreference
  resolved: ResolvedTheme
  systemDark: boolean
  ready: boolean
}

export interface ThemeStorage<T = string> {
  get(): T | null | undefined | Promise<T | null | undefined>
  set(value: T): void | Promise<void>
  watch?(listener: (value: T | null | undefined) => void): () => void
}

export type ValueMap = Partial<Record<ThemePreference, string>>
