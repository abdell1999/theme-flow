# Changelog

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
