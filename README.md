# theme-flow

Light, dark and system theme for browser extensions and Tauri apps. The preference is stored, the page follows the OS live, and every open page or window stays in sync. No runtime dependencies.

It covers the preference (`light`, `dark` or `system`), the resolved theme, the class or attribute on your page, `prefers-color-scheme` changes, storage in `localStorage`, extension storage or your own settings, and the native window theme in Tauri. It does not ship any CSS or design tokens. You decide what `dark` looks like.

It works in a web page, an extension page (popup, options, side panel) and a Tauri window.

## Install

```sh
npm install theme-flow
```

ESM only. Node 20 or later for tooling. `vue` (3.4 or later), `react` (18 or later) and `@tauri-apps/api` (2 or later) are optional peer dependencies, needed only for `theme-flow/vue`, `theme-flow/react` and `theme-flow/tauri`.

| Import | What is in it |
| --- | --- |
| `theme-flow` | `createThemeController`, `applyTheme`, `memoryStorage`, `localStorageStorage`, `fieldStorage`, `resolveTheme`, `isExtensionPage` and the types |
| `theme-flow/chrome` | `extensionStorage`, `isExtensionPage` |
| `theme-flow/tauri` | `tauriWindowTheme` |
| `theme-flow/vue` | `useTheme` for Vue |
| `theme-flow/react` | `useTheme` for React |

## Quick start

```ts
import { createThemeController, localStorageStorage } from 'theme-flow'

const theme = createThemeController({
  storage: localStorageStorage('theme'),
})

theme.state // { preference: 'system', resolved: 'dark', systemDark: true, ready: true }

await theme.setPreference('light')
await theme.toggle() // sets the opposite of the resolved theme
```

By default the controller adds the class `dark` to `<html>` when the resolved theme is dark, and removes it otherwise. Style with `html.dark { ... }`.

The preference is `light`, `dark` or `system`. With `system` the resolved theme follows `prefers-color-scheme` and changes live.

### State

`controller.state` is a frozen object, replaced on every change:

| Field | Meaning |
| --- | --- |
| `preference` | `'light'`, `'dark'` or `'system'` |
| `resolved` | `'light'` or `'dark'`: what the page shows |
| `systemDark` | whether the OS prefers dark |
| `ready` | `false` until the storage has answered (always `true` for a synchronous storage) |

Other members: `ready` (a promise that resolves once the storage has answered or failed), `subscribe(listener)` (returns an unsubscribe function), `refreshSystem()` (reads `prefers-color-scheme` again) and `destroy()` (removes the listeners).

### Options

```ts
createThemeController({
  storage,        // where the preference lives; without one it lasts while the page is open
  default: 'system', // used when the storage has nothing valid
  values,         // stored strings per preference, see below
  earlyCopy,      // localStorage key for the early copy, see below
  apply,          // options for applyTheme, your own function, or false
  onChange,       // (state, previous) => void, on every change
  matchMedia,     // replacement for window.matchMedia
})
```

## Extension (WXT or any MV3 extension)

Extension storage is asynchronous, so the first answer arrives after the page has started. `earlyCopy` keeps a copy of the preference in `localStorage`, which can be read synchronously, so the page starts with the right theme.

```ts
// entrypoints/popup/theme.ts
import { browser } from 'wxt/browser'
import { createThemeController } from 'theme-flow'
import { extensionStorage } from 'theme-flow/chrome'

export const theme = createThemeController({
  storage: extensionStorage('theme', 'local', browser),
})
```

`extensionStorage(key, area = 'local', api?)` uses `storage.local` or `storage.sync`. Without `api` it uses the `browser` or `chrome` global. `watch` notifies other pages (popup, options, content scripts) when the value changes, so they update without a reload.

On an extension page (`chrome-extension:`, `moz-extension:` or `safari-web-extension:`) with an asynchronous storage, `earlyCopy` defaults to the key `'theme-flow:preference'`. On other pages it is off. Pass a string to choose the key, or `false` to turn it off. Since a plain `http` page is not an extension page, pass the key explicitly there if you want the copy.

Things to know about the early copy:

- It holds the last preference this page saw. If the extension storage has no valid value at startup (for example it was cleared while no page was open), the page keeps the preference from the copy until the user picks one again.
- If the stored value is cleared while a page is open, that page falls back to `default` and writes `default` to the copy, so the next page opens with the same theme.
- It is written every time the preference changes, here or in another page.
- `localStorage` belongs to the extension page's origin. A content script running inside a web page does not see it, so the early copy does not help there.

### MV3 note

0.1.0 has no blocking script. The controller applies the theme when your module runs, so the first paint can happen before that if the script loads later. The early copy covers the wait for the extension storage, not the time before your module runs. Extension pages cannot use inline scripts under the default MV3 content security policy, so a blocking script would have to be a separate file; the library does not provide one yet.

## Tauri

`tauriWindowTheme` keeps the native window theme (title bar, Mica) in step with the preference. `system` is sent as `null`, which hands the choice back to the OS.

```ts
import { getCurrentWindow } from '@tauri-apps/api/window'
import { createThemeController, localStorageStorage } from 'theme-flow'
import { tauriWindowTheme } from 'theme-flow/tauri'

const theme = createThemeController({ storage: localStorageStorage('theme') })
const native = tauriWindowTheme(theme)

// Show the window only after the first native theme call, so it never opens with the wrong title bar.
await native.applied
await getCurrentWindow().show()
```

`applied` resolves once the stored preference has been sent and never rejects. With an asynchronous storage it waits for the storage to answer, so the window does not open with the fallback theme. Errors go to `console.error`. `stop()` stops following the controller.

Options: `tauriWindowTheme(controller, { window })`. `window` is any object with `setTheme(theme: 'light' | 'dark' | null): Promise<void>`. The default is the current Tauri window.

If the window starts hidden (`"visible": false` in `tauri.conf.json`), the call to `show()` above is what makes it appear.

## Keep what is already stored: `values`

If your app already stores other strings, map them:

```ts
createThemeController({
  storage: localStorageStorage('appearance'),
  values: { light: 'day', dark: 'night', system: 'auto' },
})
```

`values` is a partial map. Preferences you leave out keep their own name. Reading accepts only the mapped strings; anything else counts as "nothing stored" and falls back to `default`.

## Your own settings object: `fieldStorage`

If the theme lives as one field of the app's settings, wrap that storage:

```ts
import { createThemeController, fieldStorage } from 'theme-flow'

// settings: { get(), set(obj), watch?(listener) }, a ThemeStorage of your settings type (an interface works)
const theme = createThemeController({
  storage: fieldStorage(settings, 'theme', { defaults: { language: 'en' } }),
})
```

- `get` returns the field when it is a string, and `null` otherwise.
- `set` keeps the other fields of the object. If the object does not exist yet, it is created from `defaults` plus the field. An existing object is never filled with defaults.
- `watch` only fires when the field itself changes.
- With a typed storage, the field name is checked against the settings type (not when every property of the type is optional).

## Storages

A storage is an object with `get()`, `set(value)` and an optional `watch(listener)`. `get` and `set` can be synchronous or return a promise. `watch` returns a function that stops watching.

- `localStorageStorage(key)`: `localStorage`, with the `storage` event for other tabs and windows. Never throws if `localStorage` is blocked.
- `memoryStorage(initial?)`: in memory, notifies watchers on every `set`. Useful in tests.
- `extensionStorage(key, area?, api?)`: see above (`theme-flow/chrome`).
- `fieldStorage(storage, field, options?)`: see above.
- Your own: implement the `ThemeStorage<string>` interface. A storage that throws counts as an empty answer.

## How the theme reaches the page: `apply`

By default `apply` adds or removes the class `dark` on `<html>`. Pass options to change that, a function to do it yourself, or `false` to do nothing.

```ts
createThemeController({
  apply: {
    target: 'body',            // 'html' (default), 'body', an Element or () => Element | null
    darkClass: 'dark',         // default 'dark'; false never touches it
    lightClass: 'light',       // default false
    attribute: 'data-theme',   // default false
    attributeOnSystem: 'remove', // 'resolved' (default) or 'remove'
    colorScheme: true,         // sets color-scheme on <html>, default false
    themeColor: { light: '#ffffff', dark: '#111111' }, // <meta name="theme-color">
  },
})
```

- `attribute` gets `light` or `dark`. With the preference `system` it gets the resolved value, or is removed if `attributeOnSystem` is `'remove'`.
- `target` can be a function, which is useful for a custom element (the class goes on the host element):

```ts
createThemeController({
  apply: { target: () => document.querySelector('my-app') },
})
```

- A function `target` is evaluated on each state change. If the element appears later, create the controller once it is mounted (or destroy it and create a new one).
- `colorScheme` and `themeColor` act on the document (`<html>` and `<head>`), so don't enable them in content scripts: they would change the host page.

- A function replaces the built-in behavior:

```ts
createThemeController({
  apply: (state) => document.documentElement.setAttribute('data-mode', state.resolved),
})
```

`applyTheme(state, options?, document?)` is exported if you want to call it yourself. A throwing `apply` or `onChange` is reported with `console.error` and does not break the controller.

## Vue

```vue
<script setup lang="ts">
import type { ThemePreference } from 'theme-flow'
import { useTheme } from 'theme-flow/vue'
import { theme } from './theme'

const { preference, resolved, ready, setPreference, toggle } = useTheme(theme)
</script>

<template>
  <button :disabled="!ready" @click="toggle()">{{ resolved }}</button>
  <select :value="preference" @change="setPreference(($event.target as HTMLSelectElement).value as ThemePreference)">
    <option value="system">System</option>
    <option value="light">Light</option>
    <option value="dark">Dark</option>
  </select>
</template>
```

`preference`, `resolved`, `systemDark` and `ready` are read-only refs. `useTheme` subscribes right away and unsubscribes when the current component or effect scope is disposed. Outside a scope the subscription lasts as long as the controller.

`useTheme` is meant for the client. In SSR the scope may not be disposed, so the subscription would stay.

## React

```tsx
import { useTheme } from 'theme-flow/react'
import { theme } from './theme'

export function ThemeButton() {
  const { resolved, ready, toggle } = useTheme(theme)
  return <button disabled={!ready} onClick={() => toggle()}>{resolved}</button>
}
```

It returns the state fields (`preference`, `resolved`, `systemDark`, `ready`) plus `setPreference` and `toggle`, and re-renders when the state changes. It uses `useSyncExternalStore`. It is meant for client-rendered apps: the server snapshot is the controller's own state, which can differ from the client's after hydration.

## Limits in 0.1

- No blocking script for the first paint (see the MV3 note).
- Content scripts running inside web pages do not share the extension page's `localStorage`, so the early copy does not apply to them.
- The package does not ship CSS.

## Development

```sh
pnpm install
pnpm test
pnpm typecheck
pnpm build
pnpm lint
pnpm -C packages/theme-flow browser-check
```

`browser-check` runs the real library in Chromium: it follows `prefers-color-scheme` live, syncs two pages through `localStorage`, applies the early copy before the storage answers and sets the class on a custom element. It needs `CHROMIUM_PATH` pointing to a Chromium binary, or a Playwright Chromium install.

## License

MIT
