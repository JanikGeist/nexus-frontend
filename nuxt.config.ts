export default defineNuxtConfig({
  compatibilityDate: '2025-05-10',
  devtools: { enabled: true },

  modules: [
    '@nuxt/ui',
    '@nuxt/eslint',
  ],

  css: ['~/assets/css/main.css'],

  devServer: {
    port: 3000,
    host: '0.0.0.0',
  },

  vite: {
    // Serve Vite assets (incl. virtual modules with encoded slashes) directly,
    // bypassing Traefik which rejects %2F in URLs (removed in Traefik v3).
    server: {
      origin: 'http://localhost:3000',
    },
    ssr: {
      // apexcharts and its Vue wrapper are client-only — exclude from Nitro SSR build
      external: ['apexcharts', 'vue3-apexcharts'],
    },
  },
})
