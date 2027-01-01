// The only hosts outside the platform the browser may talk to: the trip map's
// vector tiles and its satellite imagery (see runtimeConfig below). A provider
// swapped via NUXT_PUBLIC_MAP_* needs its origin added here too.
const MAP_TILE_HOSTS = [
  "https://tiles.openfreemap.org",
  "https://server.arcgisonline.com",
];

// Icons Nuxt UI's own components render (appConfig.ui.icons defaults): the
// client-bundle scan only sees names written in this repo's source.
const NUXT_UI_ICONS = [
  "arrow-down",
  "arrow-left",
  "arrow-right",
  "arrow-up",
  "arrow-up-right",
  "check",
  "chevron-down",
  "chevron-left",
  "chevron-right",
  "chevron-up",
  "chevrons-left",
  "chevrons-right",
  "circle-alert",
  "circle-check",
  "circle-x",
  "copy",
  "copy-check",
  "ellipsis",
  "eye",
  "eye-off",
  "file",
  "folder",
  "folder-open",
  "grip-vertical",
  "hash",
  "info",
  "lightbulb",
  "loader-circle",
  "menu",
  "minus",
  "monitor",
  "moon",
  "panel-left-close",
  "panel-left-open",
  "pencil",
  "plus",
  "rotate-ccw",
  "search",
  "square",
  "star",
  "sun",
  "terminal",
  "trash",
  "triangle-alert",
  "upload",
  "x",
].map((name) => `lucide:${name}`);

// `nuxt dev` serves Vite's modules and HMR socket from localhost:3000
// (vite.server.origin below), not through Traefik.
const DEV = process.env.NODE_ENV !== "production";
const DEV_SERVER = DEV ? ["http://localhost:3000", "ws://localhost:3000"] : [];

export default defineNuxtConfig({
  compatibilityDate: "2025-05-10",
  devtools: { enabled: true },

  modules: ["@nuxt/ui", "@nuxt/eslint", "nuxt-security"],

  css: ["~/assets/css/main.css"],

  // CSS as <link> files, never inlined into the SSR head. nuxt-security adds
  // the CSP nonce to tags with regexes after masking every "…" string; the
  // inlined Tailwind CSS holds escaped quotes (Nuxt UI's
  // data-[state="active"] variants) that break that masking, and every tag
  // after them lost its nonce, the entry script included, which Chrome then
  // blocked under 'strict-dynamic' (TKT-215). scripts/check-csp-nonce.mjs
  // guards it.
  features: {
    inlineStyles: false,
  },

  // Icons ship with the app instead of being fetched at runtime (from
  // /api/_nuxt_icon, which in turn asked api.iconify.design). The scan finds
  // every `i-lucide-*` name in components, pages and the .ts files that hold
  // icon names (composables, utils); `icons` adds the ones Nuxt UI renders by
  // itself (its appConfig.ui.icons defaults). An icon name built at runtime
  // can't be scanned: add it to `icons`. Never fall back to the Iconify API,
  // which the CSP's connect-src blocks anyway.
  icon: {
    clientBundle: {
      scan: {
        globInclude: [
          "app/components/**/*.vue",
          "app/pages/**/*.vue",
          "app/layouts/**/*.vue",
          "app/app.vue",
          "app/composables/**/*.ts",
          "app/utils/**/*.ts",
        ],
      },
      icons: NUXT_UI_ICONS,
    },
    fallbackToApi: false,
  },

  // SPA mode (TKT-151): pages load their data in onMounted, so server-rendering
  // them produced empty shells at the cost of SSR memory and latency. Only the
  // public share page renders on the server (its title and a link preview need
  // no JavaScript). The server middleware that checked the session cookie
  // (middleware/auth.ts) therefore can't run: the first /api/user/me answers
  // 401 and the client redirects to /login (app/middleware/auth.global.ts).
  routeRules: {
    "/**": { ssr: false },
    "/share/**": { ssr: true },
  },

  hooks: {
    // The SPA shell (ssr: false) lists every route's chunks as <link
    // rel="prefetch">: 42 on the first page against 7 when the server rendered
    // it, including pages the visitor may never open. The router already
    // prefetches the pages whose links are on screen, so the blanket hints go
    // (TKT-151: fewer requests than before on /, /login and the inner pages).
    "build:manifest": (manifest) => {
      for (const chunk of Object.values(manifest)) chunk.prefetch = false;
    },
  },

  // Precompressed .gz and .br copies of every built asset, served by Nitro
  // to clients that accept them. HTML and API responses are compressed by
  // Traefik's compress middleware (nexus-infra).
  nitro: {
    compressPublicAssets: true,
  },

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

  // Content-Security-Policy with a fresh nonce per SSR response (TKT-127).
  // Only the CSP comes from here: HSTS, nosniff, Referrer-Policy,
  // Permissions-Policy and X-Frame-Options are set for every route by
  // Traefik's security-headers middleware (nexus-infra), so nuxt-security's
  // own copies and its other features stay off.
  //
  // frame-ancestors 'none' on every page replaces the old /ai routeRules: a
  // hidden frame could trick a click on Approve, and route rules matched the
  // path case-sensitively while vue-router doesn't (/AI/approvals/x).
  //
  // Rollback without a rebuild: NUXT_SECURITY_CONTENT_SECURITY_POLICY_REPORT_ONLY=true
  // sends the same policy as Content-Security-Policy-Report-Only.
  security: {
    // `nuxt dev` serves unbundled modules (MapLibre's worker imports them, and
    // a worker's imports carry no nonce) and fetches missing icons from
    // Iconify in the browser, so dev only reports; prod builds enforce.
    contentSecurityPolicyReportOnly: DEV,
    nonce: true,
    sri: true,
    headers: {
      contentSecurityPolicy: {
        "default-src": ["'self'"],
        "base-uri": ["'none'"],
        "object-src": ["'none'"],
        "form-action": ["'self'"],
        "frame-ancestors": ["'none'"],
        // Only same-origin frames: the admin Service Logs page embeds /grafana.
        "frame-src": ["'self'"],
        // The nonce marks Nuxt's own inline and entry scripts; 'strict-dynamic'
        // lets them load the rest of the bundle. 'self', https: and
        // 'unsafe-inline' are ignored by browsers that understand nonces and
        // only matter as a fallback for ones that don't.
        "script-src": [
          "'self'",
          "https:",
          "'unsafe-inline'",
          "'strict-dynamic'",
          "'nonce-{{nonce}}'",
        ],
        "script-src-attr": ["'none'"],
        // Vue, Nuxt UI, TipTap and MapLibre set inline styles all over.
        "style-src": ["'self'", "'unsafe-inline'"],
        "img-src": ["'self'", "data:", "blob:", ...MAP_TILE_HOSTS],
        "font-src": ["'self'", "data:"],
        "media-src": ["'self'", "blob:"],
        // Same origin only, so a service entry's health URL has to be a
        // same-origin path (e.g. /api/ha/health); MapLibre fetches tiles,
        // sprites and glyphs.
        "connect-src": ["'self'", ...MAP_TILE_HOSTS, ...DEV_SERVER],
        // MapLibre parses vector tiles in a worker it creates from a blob.
        "worker-src": ["'self'", "blob:"],
        "manifest-src": ["'self'"],
        "upgrade-insecure-requests": false,
      },
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: false,
      originAgentCluster: false,
      referrerPolicy: false,
      strictTransportSecurity: false,
      xContentTypeOptions: false,
      xDNSPrefetchControl: false,
      xDownloadOptions: false,
      xFrameOptions: false,
      xPermittedCrossDomainPolicies: false,
      xXSSProtection: false,
      permissionsPolicy: false,
    },
    requestSizeLimiter: false,
    rateLimiter: false,
    xssValidator: false,
    corsHandler: false,
    allowedMethodsRestricter: false,
    hidePoweredBy: false,
    basicAuth: false,
    csrf: false,
    removeLoggers: false,
  },

  devServer: {
    port: 3000,
    host: "0.0.0.0",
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
  },
});
