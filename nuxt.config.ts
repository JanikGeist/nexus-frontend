export default defineNuxtConfig({
  compatibilityDate: '2025-05-10',
  devtools: { enabled: true },

  modules: [
    '@nuxt/ui',
    '@nuxt/eslint',
  ],

  css: ['~/assets/css/main.css'],

  runtimeConfig: {
    public: {
      // Base URL of the OAuth2 Proxy login domain.
      // Override in production: NUXT_PUBLIC_AUTH_BASE_URL=https://login.nexusofconstructs.de
      authBaseUrl: 'http://login.nexus.localhost',
      // Keycloak end-session endpoint, used to terminate the SSO session on
      // logout (chained after /oauth2/sign_out). Override in production:
      // NUXT_PUBLIC_OIDC_LOGOUT_URL=https://auth.nexusofconstructs.de/realms/nexus/protocol/openid-connect/logout
      oidcLogoutUrl: 'http://keycloak.localhost/realms/nexus/protocol/openid-connect/logout',
    },
  },

  devServer: {
    port: 3000,
    host: '0.0.0.0',
  },

  nitro: {
    // apexcharts and its Vue wrapper are client-only. vite.ssr.external only covers
    // the Vite SSR transform — Nitro's rollup pass runs after and inlines them anyway,
    // exhausting the heap. This prevents Nitro from bundling them at all.
    externals: {
      external: ['apexcharts', 'vue3-apexcharts'],
    },
  },

  vite: {
    // Serve Vite assets (incl. virtual modules with encoded slashes) directly,
    // bypassing Traefik which rejects %2F in URLs (removed in Traefik v3).
    server: {
      origin: 'http://localhost:3000',
    },
    ssr: {
      external: ['apexcharts', 'vue3-apexcharts'],
    },
  },
})
