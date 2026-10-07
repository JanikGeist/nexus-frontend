export default defineNuxtConfig({
  compatibilityDate: "2025-05-10",
  devtools: { enabled: true },

  modules: ["@nuxt/ui", "@nuxt/eslint"],

  css: ["~/assets/css/main.css"],

  runtimeConfig: {
    public: {
      // Base URL of the OAuth2 Proxy login domain.
      // Override in production: NUXT_PUBLIC_AUTH_BASE_URL=https://login.nexusofconstructs.de
      authBaseUrl: "http://login.nexus.localhost",
      // MapLibre vector-tile style for the vacations trip map. This and the
      // satellite imagery below are the only assets in the stack the browser
      // fetches from outside the VPS — the tile host sees roughly which area is
      // being viewed (a bbox, not who or why).
      // Default is OpenFreeMap: free, no API key, no rate limit, and the same
      // open-source stack you would self-host. To keep tiles in-house, point
      // this at your own PMTiles/style URL — no component code changes:
      // NUXT_PUBLIC_MAP_STYLE_URL=https://nexusofconstructs.de/tiles/style.json
      mapStyleUrl: "https://tiles.openfreemap.org/styles/liberty",
      // Raster imagery for the trip map's Satellite toggle, drawn beneath the
      // vector style's roads and labels. It is a second external host, and it
      // is only contacted while someone has Satellite switched on. Esri World
      // Imagery needs no key; attribution is required and set below. Note the
      // {y}/{x} order. To swap providers (e.g. MapTiler with an origin-restricted key):
      // NUXT_PUBLIC_MAP_SATELLITE_URL=https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=...
      // NUXT_PUBLIC_MAP_SATELLITE_ATTRIBUTION=© MapTiler © OpenStreetMap contributors
      mapSatelliteUrl:
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      mapSatelliteAttribution: "Imagery © Esri, Maxar, Earthstar Geographics",
    },
  },

  // The Connected AI pages (approvals especially) must never be framed by
  // another site: a hidden frame could trick a click on Approve.
  routeRules: {
    "/ai": {
      headers: {
        "X-Frame-Options": "DENY",
        "Content-Security-Policy": "frame-ancestors 'none'",
      },
    },
    "/ai/**": {
      headers: {
        "X-Frame-Options": "DENY",
        "Content-Security-Policy": "frame-ancestors 'none'",
      },
    },
  },

  devServer: {
    port: 3000,
    host: "0.0.0.0",
  },

  nitro: {
    // apexcharts and its Vue wrapper are client-only. vite.ssr.external only covers
    // the Vite SSR transform — Nitro's rollup pass runs after and inlines them anyway,
    // exhausting the heap. This prevents Nitro from bundling them at all.
    externals: {
      external: ["apexcharts", "vue3-apexcharts"],
    },
  },

  vite: {
    // maplibre-gl parses vector tiles in a Web Worker. Vite's dependency
    // pre-bundling rewrites that worker to a `.cache/vite/deps/...` URL which
    // fails to load, and the failure is near-silent: raster layers still draw on
    // the main thread, so the basemap looks alive while every vector layer
    // (streets, places, labels — 109 of Liberty's 111) is never even requested.
    // Excluding maplibre-gl from pre-bundling leaves its worker import intact.
    optimizeDeps: {
      exclude: ["maplibre-gl"],
    },
    // Serve Vite assets (incl. virtual modules with encoded slashes) directly,
    // bypassing Traefik which rejects %2F in URLs (removed in Traefik v3).
    server: {
      origin: "http://localhost:3000",
    },
    ssr: {
      external: ["apexcharts", "vue3-apexcharts"],
    },
  },
});
