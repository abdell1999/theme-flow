// Example for theme-flow/nuxt: prerendered page with the theme applied from the <head>.
export default defineNuxtConfig({
  ssr: true,
  modules: ['theme-flow/nuxt'],
  themeFlow: {
    key: 'tf-demo',
    values: { system: 'auto' },
    apply: { darkClass: 'dark', themeColor: { light: '#ffffff', dark: '#111111' } },
  },
  nitro: { prerender: { routes: ['/'] } },
  compatibilityDate: '2026-12-01',
})
