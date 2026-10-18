# nexus-frontend

The web app of [Nexus of Constructs](https://nexusofconstructs.de): the
dashboard and every user-facing page (files, sharing, notifications, todos,
chat, trip planning, meals, the Connected AI page) plus the admin area.
Nuxt 3 + Nuxt UI, served behind Traefik at `/`.

## How it fits the platform

Nexus of Constructs is a set of independent services behind one sign-in. This
app holds no data of its own: every page calls the services' APIs under
`/api/<service>/*` on the same origin.

- **Auth is a cookie, never a token in JavaScript.** oauth2-proxy keeps the
  session in an `httpOnly` cookie and Traefik checks it on every API request.
  When an API answers 401 the app sends the user to `/login`, which hands over
  to oauth2-proxy and Keycloak (`NUXT_PUBLIC_AUTH_BASE_URL`).
- **Live updates** come over Server-Sent Events from nexus-realtime (chat,
  presence), nexus-notifications and nexus-vacations.
- **Content-Security-Policy** comes from `nuxt-security` with a fresh nonce per
  response; the other security headers are set by Traefik
  ([nexus-infra](https://github.com/JanikGeist/nexus-infra)). A new external
  host (for example a map tile server) has to be added to `MAP_TILE_HOSTS` in
  `nuxt.config.ts`, which feeds `connect-src`.
- **Maps:** MapLibre with OpenFreeMap vector tiles and Esri satellite imagery
  by default; both are configurable.

The APIs it calls: [nexus-user](https://github.com/JanikGeist/nexus-user-service),
[nexus-files](https://github.com/JanikGeist/nexus-files),
[nexus-sharing](https://github.com/JanikGeist/nexus-sharing),
[nexus-notifications](https://github.com/JanikGeist/nexus-notifications),
[nexus-todos](https://github.com/JanikGeist/nexus-todos),
[nexus-realtime](https://github.com/JanikGeist/nexus-realtime),
[nexus-vacations](https://github.com/JanikGeist/nexus-vacations),
[nexus-meals](https://github.com/JanikGeist/nexus-meals) and
[nexus-mcp](https://github.com/JanikGeist/nexus-mcp).

## Run locally

Start [nexus-infra](https://github.com/JanikGeist/nexus-infra) first (see its
README) and the services whose pages you want to use. Then:

```bash
docker compose up -d --build   # dev server with hot reload, needs ~/.npm-token (see below)
```

Open http://nexus.localhost and sign in with a Keycloak dev user
(`make seed-dev` in nexus-infra creates `admin`/`admin` and `user`/`user`).

Without Docker: `npm ci && npm run dev` serves the app on http://localhost:3000,
but signing in and the APIs only work through Traefik.

The shared ESLint preset (`@janikgeist/nexus-config`) is installed from GitHub
Packages, which needs a token even for reading: a classic personal access token
with only `read:packages`, in `~/.npm-token` for the Docker build and in
`NODE_AUTH_TOKEN` for `npm ci`.

## Checks

```bash
npm ci
npm run lint
npm run build
```

CI runs the same lint and build on every pull request.

## Configuration

Runtime configuration (`runtimeConfig.public` in `nuxt.config.ts`), set through
environment variables:

| Variable                                            | Purpose                                                              |
| --------------------------------------------------- | -------------------------------------------------------------------- |
| `NUXT_PUBLIC_AUTH_BASE_URL`                         | oauth2-proxy's sign-in domain, e.g. `https://login.example.com`      |
| `NUXT_PUBLIC_MAP_STYLE_URL`                         | MapLibre style for the trip map (default OpenFreeMap)                |
| `NUXT_PUBLIC_MAP_SATELLITE_URL`                     | Raster tile URL for the satellite layer (default Esri World Imagery) |
| `NUXT_PUBLIC_MAP_SATELLITE_ATTRIBUTION`             | Attribution shown with the satellite layer                           |
| `NUXT_SECURITY_CONTENT_SECURITY_POLICY_REPORT_ONLY` | `true` sends the CSP as report-only (a rollback without a rebuild)   |

## License

[Apache License 2.0](LICENSE), see also [NOTICE](NOTICE). Provided as is,
without support. Contributions are not accepted
([CONTRIBUTING.md](CONTRIBUTING.md)); security issues go through
[SECURITY.md](SECURITY.md).

Map data and imagery are credited in the app, next to the map.
