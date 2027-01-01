# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Updated Scalar (the API docs page has a new look), DOMPurify, MapLibre, the Lucide icons and Prettier

## [1.14.1] - 2027-01-01

### Changed

- Runs and builds on Node 24 (npm 11), which `nuxt-security` requires

### Fixed

- Dependabot's update PRs pass `npm ci`: npm 10 refused their lockfiles over optional peer packages

## [1.14.0] - 2027-01-01

### Changed

- Runs on Nuxt 4 and Nuxt UI 4 (before: Nuxt 3 and Nuxt UI 3). Pages look and work as before, except that a focused field has a softer ring and select boxes use 16px text on phones
- The app code lives in `app/`; `server/`, `public/` and the config files stay in the root

### Fixed

- "New folder" puts the cursor into the name field

### Security

- The Nuxt and Nuxt UI versions behind open advisories are gone, and so is `domutils`; its exceptions in `.audit-allowlist.json` are removed

## [1.13.2] - 2027-01-01

### Security

- Patched versions of `seroval`, `serialize-javascript`, `semver`, `glob`, `postcss-selector-parser` and `terser`

## [1.13.1] - 2027-01-01

### Changed

- The shared config preset comes from npmjs.com as `@nexusofconstructs/config` 1.0.1 instead of `@janikgeist/nexus-config` on GitHub Packages: `npm ci` and the Docker build need no token, so `.npmrc`, the `npm_token` build secret and the Dependabot registry token are gone (TKT-138)
- The shared workflows are pinned to nexus-packages v1.0.1

### Security

- Patched versions of the packages behind open high and critical advisories (vite, ws, js-yaml, parse5, tar, node-forge); `domutils`, used only by the build's SVG minifier, is accepted until 2027-04-01 because svgo has no release with the fix

## [1.13.0] - 2026-12-04

### Changed

- The Connected AI pages show the AI tools by their new names (`todos_list` instead of `todos.list`); activity and approvals stored under the old names are shown the same way

### Added

- The AI approval page words the approvals for removing a planned meal, clearing a planned day, removing a shopping list line and removing all ticked lines
- The trip's "Who has access" dialog tells members that someone who connects an AI assistant can let it read the trip, including proposals and comments
- The AI approval page words the approvals for deleting a label, and for pausing or deleting a repeating todo
- The AI approval page shows approvals for replacing a recipe's content, clearing a todo's description and for an AI client that keeps making changes (more than 10 within 2 minutes), with the tools it used

## [1.12.0] - 2026-12-04

### Changed

- Pages render in the browser instead of on the server, except the public share page: the server no longer builds an empty page shell for every visit
- The session is checked once when the app opens, not on every click: moving between pages no longer waits for two requests to the user service. A session that has expired sends you to the sign-in page on the next request, and back to the page you were on afterwards
- The dashboard cards load on the dashboard only
- Live updates (chat, trips) reconnect on their own after a restart or a server error, waiting longer after each failed attempt, and a chat catches up on what it missed, also in a room where nothing had been posted yet
- The notification bell updates live over the same stream as chat and the AI approvals: a tab holds one stream instead of two, a new notification, or one read or deleted in another tab, shows at once, and after a lost connection the inbox is read again
- Moving between a normal and a full-width page (the trip map) keeps the live streams open instead of closing and reopening them
- A hidden browser tab stops sending presence heartbeats and picks them up again as soon as it is shown
- The public share page asks for the link's details and its access token at the same time, and shows an image preview from a small thumbnail instead of downloading the whole file into the browser first
- "Shared with me" on the files page fetches the access tokens of all entries in one request, looks each owner up once, and fills in names a few at a time; names in "My shares" load a few at a time too
- Small image previews (the icons in file lists and on "My shares") load a thumbnail sized to the icon instead of the whole picture or a 400 px thumbnail
- The first page load makes fewer requests than before (about 96 against 103 on the dashboard, 11 against 50 on the sign-in page): the app no longer announces every page's code up front
- The trip map updates only the pins that changed when a vote or proposal arrives, and re-frames the map only when a proposal was added or removed
- Chat looks up names, quoted messages and read receipts once per change instead of once per message
- The todo page loads labels and todos side by side; returning to the shopping list tab refreshes it once instead of twice
- Pages load about a fifth of the JavaScript they did: the map library (about 1 MB) is loaded only on pages that show a trip map, not in the entry chunk every page downloads (entry chunk 1,274 KB → 249 KB)
- Built assets are served precompressed (gzip and Brotli)
- Icons ship with the app instead of being fetched from the icon API at runtime
- The share dialogs on the files pages, with their rich-text editor, load on first open; the QR code encoder loads when a public link is created
- The recipe cover image loads with high priority
- The API reference viewer (about 3 MB) is no longer prefetched on every page, only loaded on the admin API documentation page
- The Day view's backlog asks the server for undated todos instead of loading every open todo; the todo editor reads the description from the todo itself, since lists no longer carry it

### Removed

- Unused dependencies `@tiptap/extension-color` and `@iconify-json/simple-icons`; `marked` aligned to the major version the Markdown editor uses

### Fixed

- The "Map unavailable" placeholder shows its icon again (the icon name no longer exists in Lucide)

## [1.11.3] - 2026-12-02

### Changed

- Releases are built once in CI and deployed by image digest: the VPS no longer builds, the migration runs before the swap, and a failed smoke test rolls back to the previous release (also by hand with the Rollback workflow)

### Security

- tar 8 for the build toolchain (`@mapbox/node-pre-gyp` via `@vercel/nft`), fixing path-traversal and parser advisories in tar 7; build time only, not part of the shipped server

## [1.11.2] - 2026-12-01

### Security

- Updated ws (development server only) to fix a memory-exhaustion advisory

### Fixed

- Chrome no longer shows only the header bar: the app's scripts carry the CSP nonce again, because CSS is served as files instead of being inlined into the page; the build fails if a script or stylesheet lacks the nonce

## [1.11.1] - 2026-12-01

### Security

- Updated undici, node-forge, cross-spawn, simple-git, @nuxt/devtools and dompurify to fix high and critical advisories

## [1.11.0] - 2026-10-18

### Added

- Published under the Apache License 2.0, with NOTICE, SECURITY.md, CONTRIBUTING.md, a README and this changelog
- The trip page credits the country and airport data

### Changed

- Node 22, with patched Nuxt, Vue, tiptap, MapLibre and Scalar
- Lists follow `nextCursor` (todos, labels, recurring todos, trips, chat rooms)
- ApexCharts removed (no charts left)
- Production image runs as a non-root user with tini and a healthcheck
- CI runs the shared workflows from nexus-packages, with typecheck and a blocking dependency audit

### Fixed

- Icons load again after the dependency refresh
- Type errors found by `nuxt typecheck`

### Security

- Content-Security-Policy with a per-request nonce (nuxt-security)
- Share messages render without inline styles

## [1.10.0] - 2026-10-08

### Added

- Put the trip's chat on the trip page
- Download a folder as a zip from the file browser

## [1.9.0] - 2026-10-08

### Added

- One helper for API errors (RFC 9457 Problem Details)
- Follow the nexus-user API alignment (camelCase, PATCH, lists)

### Changed

- Lint, format and tsconfig from the shared preset

## [1.8.0] - 2026-10-06

### Added

- Connected AI page: banner and tabs like Todos and Meals

## [1.7.0] - 2026-10-06

### Added

- Approve or deny an AI agent's sensitive actions
- List every todo of a batch on the approval page
- Show what else an approved action changes
- Say when an approval was decided on the phone

## [1.6.0] - 2026-10-06

### Added

- Connected AI page
- Permission switches and activity on the Connected AI page

## [1.5.1] - 2026-10-06

### Added

- Log out without the Keycloak confirmation page
- Make the admin roles page read-only

## [1.5.0] - 2026-10-03

### Added

- : Meals shopping tab
- : add planned meals to the shopping list from the plan

## [1.4.0] - 2026-10-03

### Added

- : Meals settings tab for meal slots and kcal targets
- : Meals plan tab with week grid, day list and entry panel
- : recipe suggestions in the plan entry panel

## [1.3.0] - 2026-10-03

### Added

- Meals area with recipe list and recipe detail
- Recipe form with Markdown editor, ingredient picker and steps
- My ingredients tab and admin ingredient catalog
- Recipe cover photo in the form and on the list
- Redesigned recipe page with step progress
- Description on recipe cards, smaller cover images

## [1.2.12] - 2026-09-30

### Added

- Remove plant monitoring UI
- Remove device firmware admin UI

## [1.2.11] - 2026-09-27

### Added

- Satellite toggle for the trip map

## [1.2.10] - 2026-09-27

### Added

- Run a runoff from the trip page

## [1.2.9] - 2026-09-27

### Fixed

- Log into GHCR with the job token on deploy

## [1.2.8] - 2026-08-24

No user-facing changes recorded.

## [1.2.7] - 2026-08-24

### Added

- Chat UI on the platform live channel

## [1.2.6] - 2026-08-23

### Added

- Show who is in a trip, and update it live
- Ping a spot on the trip map

## [1.2.5] - 2026-08-23

### Added

- Render link preview cards in vacation comment threads

## [1.2.4] - 2026-08-23

### Added

- Attach photos to vacation comments

## [1.2.3] - 2026-08-22

### Added

- Collapse the header nav into a menu on phones

## [1.2.2] - 2026-08-22

### Added

- Add a place search box to the trip map

## [1.2.1] - 2026-08-22

### Fixed

- Resolve the MapLibre worker through Vite so vector layers render

## [1.2.0] - 2026-08-22

### Added

- Add vacations UI (trips, map proposals, voting, comments, access)
- Replace the flight-time chip with country, distance, and a search link
- Recover the country, distance and search link chip onto main

## [1.1.15] - 2026-07-26

### Added

- Add batch file upload with progress tracking and confirmation dialog

## [1.1.14] - 2026-07-26

### Added

- Add concurrent file uploads with per-file progress tracking

## [1.1.13] - 2026-07-12

### Added

- Add ntfy phone push settings to notification preferences
- Embed Grafana service logs in admin

## [1.1.12] - 2026-07-09

### Added

- Add ntfy phone push settings to notification preferences

## [1.1.11] - 2026-07-09

### Added

- Todos UI with command-center hub and calendar views

## [1.1.10] - 2026-06-28

### Added

- Filter files by type in the browser
- Inline video playback with thumbnails in the file browser

## [1.1.9] - 2026-06-28

### Added

- Load gallery previews from thumbnail endpoint

## [1.1.8] - 2026-06-24

### Added

- Rich-text share messages with popup editor + feedback

## [1.1.7] - 2026-06-24

### Added

- Sharing message in share UI and public link page

## [1.1.6] - 2026-06-22

### Fixed

- Open file picker via native label so upload works on mobile

## [1.1.5] - 2026-06-22

### Added

- Multi-file upload with verify dialog on shared links

## [1.1.4] - 2026-06-14

No user-facing changes recorded.

## [1.1.3] - 2026-06-14

### Added

- Unified API documentation page

## [1.1.2] - 2026-06-13

### Added

- Honour a same-site rd return target on the login page

## [1.1.1] - 2026-06-12

### Fixed

- Production login/logout flow (env passthrough + Keycloak session termination)

## [1.1.0] - 2026-06-12

### Added

- Switch login flow to OAuth2 Proxy

## [1.0.16] - 2026-06-12

### Fixed

- Service cards link to url or internal route, non-clickable if no url

## [1.0.15] - 2026-06-12

### Fixed

- Use single-value version output and lowercase owner in deploy script

## [1.0.14] - 2026-06-11

### Fixed

- Use metadata-action output for image tag to ensure lowercase

## [1.0.13] - 2026-06-11

### Fixed

- Use metadata-action output for image tag to ensure lowercase

## [1.0.12] - 2026-06-11

### Changed

- Build Docker image in CI and push to GHCR, VPS only pulls

### Fixed

- Exclude apexcharts from Nitro bundler to prevent OOM

## [1.0.11] - 2026-06-11

### Fixed

- Bump Nitro build heap to 1024 MB

## [1.0.10] - 2026-06-11

### Added

- Support url field on ServiceEntry

### Fixed

- Cap Node memory during VPS build to prevent OOM slowdowns
- Lower Node heap cap and exclude apexcharts from Nitro SSR build

## [1.0.9] - 2026-05-26

No user-facing changes recorded.

## [1.0.8] - 2026-05-26

### Added

- Sensor history chart with period selector and watering annotations

## [1.0.7] - 2026-04-28

No user-facing changes recorded.

## [1.0.6] - 2026-04-28

### Added

- Feature/plant monitoring improvements

## [1.0.5] - 2026-04-26

### Added

- Feature/notification settings UI

## [1.0.4] - 2026-04-12

### Added

- Feature/gallery view

## [1.0.3] - 2026-04-12

### Added

- Add QR code and native OS share to public link sharing

## [1.0.2] - 2026-04-11

### Added

- Feature/shared folder browser

## [1.0.1] - 2026-04-03

### Fixed

- Remove health check (frontend has no /health endpoint)

## [1.0.0] - 2026-04-03

### Added

- Initial release
- Develop
- Develop
- Feature/service health
- Develop
- Feature/service health
- Develop

### Changed

- Switch to tag-triggered deploy with health check and concurrency guard

[Unreleased]: https://github.com/JanikGeist/nexus-frontend/compare/v1.14.1...HEAD
[1.14.1]: https://github.com/JanikGeist/nexus-frontend/compare/v1.14.0...v1.14.1
[1.14.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.13.2...v1.14.0
[1.13.2]: https://github.com/JanikGeist/nexus-frontend/compare/v1.13.1...v1.13.2
[1.13.1]: https://github.com/JanikGeist/nexus-frontend/compare/v1.13.0...v1.13.1
[1.13.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.11.3...v1.12.0
[1.11.3]: https://github.com/JanikGeist/nexus-frontend/compare/v1.11.2...v1.11.3
[1.11.2]: https://github.com/JanikGeist/nexus-frontend/compare/v1.11.1...v1.11.2
[1.11.1]: https://github.com/JanikGeist/nexus-frontend/compare/v1.11.0...v1.11.1
[1.11.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.5.1...v1.6.0
[1.5.1]: https://github.com/JanikGeist/nexus-frontend/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.12...v1.3.0
[1.2.12]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.11...v1.2.12
[1.2.11]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.10...v1.2.11
[1.2.10]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.9...v1.2.10
[1.2.9]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.8...v1.2.9
[1.2.8]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.7...v1.2.8
[1.2.7]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.6...v1.2.7
[1.2.6]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.5...v1.2.6
[1.2.5]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.4...v1.2.5
[1.2.4]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.3...v1.2.4
[1.2.3]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/JanikGeist/nexus-frontend/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.15...v1.2.0
[1.1.15]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.14...v1.1.15
[1.1.14]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.13...v1.1.14
[1.1.13]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.12...v1.1.13
[1.1.12]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.11...v1.1.12
[1.1.11]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.10...v1.1.11
[1.1.10]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.9...v1.1.10
[1.1.9]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.8...v1.1.9
[1.1.8]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.7...v1.1.8
[1.1.7]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.6...v1.1.7
[1.1.6]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.5...v1.1.6
[1.1.5]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.4...v1.1.5
[1.1.4]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.3...v1.1.4
[1.1.3]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.2...v1.1.3
[1.1.2]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/JanikGeist/nexus-frontend/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.16...v1.1.0
[1.0.16]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.15...v1.0.16
[1.0.15]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.14...v1.0.15
[1.0.14]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.13...v1.0.14
[1.0.13]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.12...v1.0.13
[1.0.12]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.11...v1.0.12
[1.0.11]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.10...v1.0.11
[1.0.10]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.9...v1.0.10
[1.0.9]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.8...v1.0.9
[1.0.8]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.7...v1.0.8
[1.0.7]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.6...v1.0.7
[1.0.6]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.5...v1.0.6
[1.0.5]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.4...v1.0.5
[1.0.4]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.2...v1.0.3
[1.0.2]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/JanikGeist/nexus-frontend/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/JanikGeist/nexus-frontend/releases/tag/v1.0.0
