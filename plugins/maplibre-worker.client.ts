// maplibre-gl v6 locates its worker by appending `maplibre-gl-worker.mjs` to
// its own `import.meta.url`, expecting to sit unbundled beside its dist files.
// After a Rollup build it lives in a hashed chunk (/_nuxt/<hash>.js), so that
// resolves to /_nuxt/maplibre-gl-worker.mjs — which Rollup never emits, because
// the file is referenced only as a runtime-constructed string, not an import.
//
// Without the worker no vector tile is parsed, and the failure is near-silent:
// the style's single raster terrain layer still draws on the main thread, so
// the basemap looks alive while all 109 vector layers (streets, places, labels)
// never render. TripMap's `map.on('error')` guard does not catch it either — it
// only fires before the style loads, and the style itself loads fine.
//
// `vite.optimizeDeps.exclude` in nuxt.config.ts covers the same symptom in dev,
// where maplibre is served unbundled and its sibling lookup succeeds. It has no
// effect on a production build, which is why this needs fixing separately.
//
// `?worker&url` makes Vite bundle the worker — including its own
// ./maplibre-gl-shared.mjs import, which a plain `?url` copy would leave
// dangling — and hand back the emitted asset's real, hashed URL.
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

export default defineNuxtPlugin(() => {
  setWorkerUrl(workerUrl);
});
