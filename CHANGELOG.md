# Changelog

## 0.3.1 - 2026-12-31

- `theme-flow/nuxt`: `key` is optional and defaults to `'theme-flow'`, so the module works right after `nuxt module add theme-flow`. An empty `key` still throws.
- README: the one on GitHub is now the same as the package's, with the web page and Nuxt sections.

## 0.3.0 - 2026-12-30

- `toggle({ revertToSystem: true })` goes back to `system` when the new theme is the one the system prefers, so a two-state button does not stop following the system. Plain `toggle()` is unchanged, and it still works as an event handler.
- README: `themeScript` under a strict content security policy, with a nonce or an external file.

## 0.2.0 - 2026-12-17

Web pages and Nuxt.

- `themeScript`: source of an inline `<head>` script that applies the theme before the first paint, from `key`, `default`, `values` and `apply` (`target` can only be `'html'`). Reads `localStorage`, never writes to it.
- `theme-flow/nuxt`: Nuxt module configured under `themeFlow` in `nuxt.config`. It puts the script first in `<head>`, creates the controller (`controller: 'auto'`) and auto-imports `useTheme`. On the server `useTheme()` and `$theme` give a fixed state, and on a server-rendered or prerendered page the client keeps it until hydration ends.
- `theme-flow/nuxt/runtime`: `themeFlowOptions` and `registerTheme`, for `controller: 'manual'` from a client plugin.
- `theme-flow/vue`: `provideTheme(app, controller)`, and `useTheme()` without an argument uses the provided controller.

## 0.1.0 - 2026-12-16

First release.

- `createThemeController`: preference `light`, `dark` or `system`, resolved theme, live `prefers-color-scheme`, `setPreference`, `toggle`, `subscribe`, `refreshSystem` and `destroy`.
- `applyTheme` and the `apply` option: class, attribute, `color-scheme` and `theme-color` on `<html>`, `<body>`, an element or a function that returns one.
- `localStorageStorage`, `memoryStorage` and `fieldStorage` (one field of an app settings object).
- `values` to keep strings already stored by the app.
- `earlyCopy`: a synchronous copy of the preference in `localStorage`, on by default on extension pages with an asynchronous storage.
- `theme-flow/chrome`: `extensionStorage` over `storage.local` or `storage.sync`, with `watch` across pages.
- `theme-flow/tauri`: `tauriWindowTheme` sets the native window theme; `applied` resolves once the stored preference has been sent, waiting for an asynchronous storage.
- `theme-flow/vue` and `theme-flow/react`: `useTheme`.
