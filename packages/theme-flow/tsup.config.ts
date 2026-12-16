import { defineConfig } from 'tsup'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'chrome/index': 'src/chrome/index.ts',
    'tauri/index': 'src/tauri/index.ts',
    'vue/index': 'src/vue/index.ts',
    'react/index': 'src/react/index.ts',
    'nuxt/module': 'src/nuxt/module.ts',
    'nuxt/runtime/index': 'src/nuxt/runtime/index.ts',
    'nuxt/runtime/plugin': 'src/nuxt/runtime/plugin.ts',
  },
  format: ['esm'],
  dts: true,
  clean: true,
  // `theme-flow/vue` stays a bare import in the Nuxt runtime so the app's useTheme and the plugin share one injection key.
  external: ['vue', 'react', '@tauri-apps/api', '#app', '@nuxt/kit', 'nuxt', 'theme-flow/vue'],
})
