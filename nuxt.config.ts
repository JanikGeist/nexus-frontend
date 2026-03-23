export default defineNuxtConfig({
  compatibilityDate: '2025-05-10',
  devtools: { enabled: true },

  modules: [
    '@nuxt/ui',
    '@nuxt/eslint',
  ],

  css: ['~/assets/css/main.css'],

  routeRules: {
    '/api/**': { proxy: 'http://localhost:8080/api/**' },
    '/auth/**': { proxy: 'http://localhost:8080/auth/**' },
  },

  devServer: {
    port: 3000,
  },
})
