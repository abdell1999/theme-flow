import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '#app': fileURLToPath(new URL('./test/nuxt/app-stub.ts', import.meta.url)),
      'theme-flow/vue': fileURLToPath(new URL('./src/vue/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'happy-dom',
    // Node 25+ has its own localStorage, undefined without a file, and it hides the one from happy-dom.
    // Node 20 does not know the flag and would not start.
    execArgv: process.allowedNodeEnvironmentFlags.has('--experimental-webstorage') ? ['--no-experimental-webstorage'] : [],
  },
})
