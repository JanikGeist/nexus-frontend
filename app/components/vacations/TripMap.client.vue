<script setup lang="ts">
// Client-only: maplibre-gl touches `window` at import time, so an SSR pass
// crashes. The .client suffix keeps it out of the server bundle entirely —
// same convention as RichTextEditor.client.vue.
//
// COORDINATE ORDER: MapLibre is [lng, lat] everywhere; our API is { lat, lng }.
// Every crossing between the two is swapped explicitly below.
// maplibre-gl v6 has no default export, and its `Map` would shadow the built-in
// Map used for the marker index — hence the aliased named imports.
//
// Always rendered as <LazyVacationsTripMap>: maplibre-gl (about 1 MB) then
// lives in this component's own chunk, loaded only on the pages that show a
// map, instead of in the entry chunk every page downloads.
import {
  MapLibreMap,
  Marker,
  LngLatBounds,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// maplibre-gl v6 locates its worker by appending `maplibre-gl-worker.mjs` to
// its own `import.meta.url`, expecting to sit unbundled beside its dist files.
// After a Rollup build it lives in a hashed chunk (/_nuxt/<hash>.js), so that
// resolves to /_nuxt/maplibre-gl-worker.mjs, which Rollup never emits.
// Without the worker no vector tile is parsed, and the failure is near-silent:
// the style's raster layer still draws, so the basemap looks alive while all
// vector layers (streets, places, labels) never render, and `map.on('error')`
// does not fire either. `vite.optimizeDeps.exclude` in nuxt.config.ts covers
// the same symptom in dev only.
// `?worker&url` makes Vite bundle the worker, including its own
// ./maplibre-gl-shared.mjs import, and hands back the emitted asset's hashed
// URL. Set in setup, before onMounted creates the map.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { PlaceResult, Proposal } from "~/composables/useVacations";
import type { TripPing } from "~/composables/useTripLive";
import {
  netScore,
  proposalTitle,
  useMapBasemap,
  useMapFollowSelection,
} from "~/composables/useVacations";

setWorkerUrl(workerUrl);

const props = withDefaults(
  defineProps<{
    proposals?: Proposal[];
    selectedId?: string | null;
    lockedProposalId?: string | null;
    /** Click-to-drop mode for the proposal picker. */
    pickMode?: boolean;
    /** Pre-existing draft point in pick mode, e.g. when reopening the modal. */
    draft?: { lat: number; lng: number } | null;
    /** Live "look at this spot" markers from everyone in the trip. */
    pings?: TripPing[];
    /** False for a viewer who is not a trip member — hides the ping gesture. */
    canPing?: boolean;
    height?: string;
  }>(),
  {
    proposals: () => [],
    selectedId: null,
    lockedProposalId: null,
    pickMode: false,
    draft: null,
    pings: () => [],
    canPing: false,
    height: "100%",
  },
);

const emit = defineEmits<{
  pick: [coords: { lat: number; lng: number }];
  /** A search result was chosen in pick mode — carries the place's name so the
   *  proposal form can offer it as a label. */
  place: [place: PlaceResult];
  select: [id: string];
  deselect: [];
  /** Someone asked the trip to look at this spot. */
  ping: [coords: { lat: number; lng: number }];
}>();

const container = ref<HTMLDivElement | null>(null);
/** Set when the style/tiles fail — the parent swaps in manual lat/lng inputs. */
const tileError = ref(false);
/** Session-scoped display preference; see useMapFollowSelection(). */
const followSelection = useMapFollowSelection();
/** Street map or satellite imagery; persisted, see useMapBasemap(). */
const basemap = useMapBasemap();

let map: MapLibreMap | null = null;
let markers = new Map<string, Marker>();
let pingMarkers = new Map<string, Marker>();
let draftMarker: Marker | null = null;
let resizeObserver: ResizeObserver | null = null;
let onEscape: ((e: KeyboardEvent) => void) | null = null;

// ── Marker elements ───────────────────────────────────────────────────────────

// DOM markers rather than a GeoJSON source + symbol layer: a trip has a handful
// of proposals, and a plain element lets us render the vote tally with Tailwind
// instead of sprite/paint expressions.
// The element handed to MapLibre is a bare wrapper we never restyle: MapLibre
// adds its own `maplibregl-marker` class to it, which carries the absolute
// positioning its transforms rely on. All of our styling goes on an inner
// button instead, so re-styling on selection can't clobber that class and
// knock every pin out of position.
function buildMarkerEl(proposal: Proposal): HTMLElement {
  const wrapper = document.createElement("div");

  // An inner relative box holds the pin, so the name label can be positioned
  // absolutely against it. The label must not affect the wrapper's size:
  // MapLibre anchors the marker on the element's centre, so a label that grew
  // the box would drag the pin off its actual coordinate.
  const inner = document.createElement("div");
  inner.className = "relative inline-flex";

  const pin = document.createElement("button");
  pin.type = "button";
  pin.dataset["pin"] = proposal.id;
  pin.title = proposalTitle(proposal);
  pin.addEventListener("click", (e) => {
    e.stopPropagation(); // don't let the map's own click handler also fire
    // Clicking the pin that is already selected clears it, so the same gesture
    // that selects also undoes it.
    if (props.selectedId === proposal.id) emit("deselect");
    else emit("select", proposal.id);
  });

  const label = document.createElement("span");
  label.dataset["label"] = proposal.id;
  label.textContent = proposalTitle(proposal);

  inner.appendChild(pin);
  inner.appendChild(label);
  wrapper.appendChild(inner);
  applyMarkerStyle(wrapper, proposal);
  return wrapper;
}

function applyMarkerStyle(wrapper: HTMLElement, proposal: Proposal) {
  const pin = wrapper.querySelector("button");
  const label = wrapper.querySelector<HTMLElement>("[data-label]");
  if (!pin) return;

  const selected = props.selectedId === proposal.id;
  const locked = props.lockedProposalId === proposal.id;
  const anySelected =
    props.selectedId !== null && props.selectedId !== undefined;
  const score = netScore(proposal);

  const tone = locked
    ? "bg-primary-600"
    : score > 0
      ? "bg-green-600"
      : score < 0
        ? "bg-red-600"
        : "bg-gray-600";

  // Selection is carried by three reinforcing cues rather than size alone,
  // which was too easy to lose against a busy basemap:
  //   1. every other pin recedes (dimmed and desaturated), so the selected one
  //      is the only fully saturated thing on the map;
  //   2. the selected pin gets a thick white collar and a deep shadow, which
  //      separates it from terrain and roads at any zoom;
  //   3. it lifts slightly and rises above its neighbours.
  const recede = anySelected && !selected;
  wrapper.style.zIndex = selected ? "20" : "1";

  pin.className = [
    "flex items-center justify-center rounded-full text-white font-semibold cursor-pointer",
    "tabular-nums transition-all duration-200 ring-white dark:ring-gray-900",
    selected
      ? "w-11 h-11 text-sm ring-4 shadow-xl -translate-y-0.5 scale-105"
      : "w-8 h-8 text-xs ring-2 shadow-md",
    recede ? "opacity-45 saturate-50" : "opacity-100",
    tone,
  ].join(" ");

  pin.textContent = locked ? "★" : score > 0 ? `+${score}` : String(score);

  // The name only appears for the selected pin — it says which proposal you are
  // looking at without needing to match a colour back to the list. It sits to
  // the right normally, but flips to the left for a pin near the right edge so
  // the name isn't clipped off the map.
  if (label) {
    let side = "left-full ml-2";
    if (selected && map) {
      const width = map.getContainer().clientWidth;
      const { x } = map.project([proposal.lng, proposal.lat]);
      if (x > width - 180) side = "right-full mr-2";
    }
    label.className = [
      "absolute top-1/2 -translate-y-1/2 whitespace-nowrap pointer-events-none",
      "rounded-md px-2 py-1 text-xs font-medium shadow-lg transition-opacity duration-200",
      "bg-white/95 text-gray-900 ring-1 ring-black/10",
      "dark:bg-gray-900/95 dark:text-white dark:ring-white/15",
      side,
      selected ? "opacity-100" : "opacity-0",
    ].join(" ");
  }
}

function clearMarkers() {
  markers.forEach((m) => m.remove());
  markers = new Map();
}

/**
 * Brings the markers in line with the proposals by id: new ones are added,
 * gone ones removed, the rest moved and restyled in place. A live event
 * (a vote, a comment) used to remove and rebuild every marker; now it touches
 * only what changed. Returns whether the set of ids changed, the only case in
 * which the camera should reframe.
 */
function syncMarkers(): boolean {
  if (!map) return false;
  let idsChanged = false;

  const present = new Set(props.proposals.map((p) => p.id));
  for (const [id, marker] of markers) {
    if (present.has(id)) continue;
    marker.remove();
    markers.delete(id);
    idsChanged = true;
  }

  for (const proposal of props.proposals) {
    const existing = markers.get(proposal.id);
    if (!existing) {
      const marker = new Marker({ element: buildMarkerEl(proposal) })
        .setLngLat([proposal.lng, proposal.lat])
        .addTo(map);
      markers.set(proposal.id, marker);
      idsChanged = true;
      continue;
    }
    const at = existing.getLngLat();
    if (at.lng !== proposal.lng || at.lat !== proposal.lat) {
      existing.setLngLat([proposal.lng, proposal.lat]);
    }
    const el = existing.getElement();
    const title = proposalTitle(proposal);
    const pin = el.querySelector<HTMLElement>("button");
    if (pin && pin.title !== title) pin.title = title;
    const label = el.querySelector<HTMLElement>("[data-label]");
    if (label && label.textContent !== title) label.textContent = title;
    applyMarkerStyle(el, proposal);
  }
  return idsChanged;
}

// ── Pings ─────────────────────────────────────────────────────────────────────

// A ping is amber on purpose: every proposal pin is green/red/grey/primary by
// vote, so a colour none of them can take is the one thing guaranteed to read
// as "not a proposal" at a glance.
function buildPingEl(ping: TripPing): HTMLElement {
  const wrapper = document.createElement("div");

  // pointer-events-none throughout: a ping is something to look at, and a
  // marker that swallowed taps would block both the map and the pin under it.
  const inner = document.createElement("div");
  inner.className =
    "relative flex items-center justify-center pointer-events-none";

  const ripple = document.createElement("span");
  ripple.className =
    "absolute w-12 h-12 rounded-full bg-amber-400/50 animate-ping";

  const dot = document.createElement("span");
  dot.className = [
    "relative w-4 h-4 rounded-full bg-amber-500",
    "ring-2 ring-white dark:ring-gray-900 shadow-lg",
  ].join(" ");

  const label = document.createElement("span");
  label.textContent = ping.isSelf ? "You" : ping.username;
  label.className = [
    "absolute left-full ml-2.5 whitespace-nowrap rounded-full px-2 py-0.5",
    "text-[11px] font-semibold shadow-lg bg-amber-500 text-white",
  ].join(" ");

  inner.append(ripple, dot, label);
  wrapper.appendChild(inner);
  // Above the proposal pins: a ping is the newest thing on the map and only
  // lives for a few seconds, so it should never arrive underneath something.
  wrapper.style.zIndex = "30";
  return wrapper;
}

/** Adds markers for new pings and removes the ones that have expired. */
function syncPings() {
  if (!map) return;
  const live = new Set(props.pings.map((p) => p.id));

  for (const [id, marker] of pingMarkers) {
    if (!live.has(id)) {
      marker.remove();
      pingMarkers.delete(id);
    }
  }

  for (const ping of props.pings) {
    if (pingMarkers.has(ping.id)) continue;
    const marker = new Marker({ element: buildPingEl(ping) })
      .setLngLat([ping.lng, ping.lat])
      .addTo(map);
    pingMarkers.set(ping.id, marker);
  }
}

function clearPings() {
  pingMarkers.forEach((m) => m.remove());
  pingMarkers = new Map();
}

// ── Ping gesture ──────────────────────────────────────────────────────────────

/**
 * Long-press to ping — the gesture that needs no button and no mode, which is
 * what makes it the primary one on a phone. The armed-tap button below exists
 * because a long press is invisible until someone tells you about it.
 */
const LONG_PRESS_MS = 450;
/** A press that wanders this far is a pan, not a ping. */
const LONG_PRESS_SLOP_PX = 12;

/** One tap of ping mode, armed from the button. */
const pingArmed = ref(false);

let pressTimer: ReturnType<typeof setTimeout> | null = null;
let pressStart: { x: number; y: number } | null = null;
/** A long press ends in a click too; this stops it also clearing the selection. */
let swallowNextClick = false;

function cancelPress() {
  if (pressTimer) clearTimeout(pressTimer);
  pressTimer = null;
  pressStart = null;
}

/** Container-relative point -> coordinates, via the map's own projection. */
function coordsAt(clientX: number, clientY: number) {
  if (!map) return null;
  const rect = map.getContainer().getBoundingClientRect();
  const { lat, lng } = map.unproject([clientX - rect.left, clientY - rect.top]);
  return { lat, lng };
}

function firePing(clientX: number, clientY: number) {
  const coords = coordsAt(clientX, clientY);
  if (!coords) return;
  emit("ping", coords);
  // The ping comes back from the server in a moment and that is the real
  // confirmation; this is just the tap feeling like it did something.
  navigator.vibrate?.(15);
}

function onPointerDown(e: PointerEvent) {
  if (!props.canPing || props.pickMode || pingArmed.value) return;
  // A press that starts on a proposal pin belongs to that pin.
  if ((e.target as HTMLElement).closest("[data-pin]")) return;

  pressStart = { x: e.clientX, y: e.clientY };
  pressTimer = setTimeout(() => {
    if (!pressStart) return;
    firePing(pressStart.x, pressStart.y);
    swallowNextClick = true;
    cancelPress();
  }, LONG_PRESS_MS);
}

function onContextMenu(e: Event) {
  if (props.canPing && !props.pickMode) e.preventDefault();
}

function onPointerMove(e: PointerEvent) {
  if (!pressStart) return;
  const moved = Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y);
  if (moved > LONG_PRESS_SLOP_PX) cancelPress();
}

// ── Off-screen pings ──────────────────────────────────────────────────────────

/**
 * Bumped whenever the camera settles, so the off-screen list recomputes without
 * making every frame of a pan reactive.
 */
const viewportVersion = ref(0);

/**
 * Pings that landed outside the current view.
 *
 * The whole point of a ping is that it does not drag anyone's map: someone
 * pointing at a spot must not yank the person reading a proposal three
 * countries away. So an off-screen ping becomes a chip that says who and which
 * way, and moving the camera stays the reader's decision.
 */
const offscreenPings = computed(() => {
  void viewportVersion.value;
  if (!map || props.pings.length === 0) return [];
  const { clientWidth: w, clientHeight: h } = map.getContainer();
  return props.pings.filter((ping) => {
    const { x, y } = map!.project([ping.lng, ping.lat]);
    return x < 0 || y < 0 || x > w || y > h;
  });
});

const ARROWS = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];

/** Roughly which way to look — a hint, so great-circle exactness is not the job. */
function arrowTo(ping: TripPing): string {
  if (!map) return "→";
  const centre = map.getCenter();
  const bearing =
    Math.atan2(ping.lng - centre.lng, ping.lat - centre.lat) * (180 / Math.PI);
  return ARROWS[Math.round(((bearing + 360) % 360) / 45) % 8]!;
}

function flyToPing(ping: TripPing) {
  map?.flyTo({ center: [ping.lng, ping.lat], duration: 700 });
}

/** At most three chips; beyond that they would cover the map they point at. */
const MAX_CHIPS = 3;
const chipPings = computed(() => offscreenPings.value.slice(0, MAX_CHIPS));
const extraChips = computed(() =>
  Math.max(0, offscreenPings.value.length - MAX_CHIPS),
);

// ── Satellite basemap ─────────────────────────────────────────────────────────

const SATELLITE_ID = "satellite";

/**
 * Adds the imagery as a raster layer inside the vector style rather than
 * swapping styles. A setStyle() round trip would throw away the style's roads
 * and labels, which are exactly what makes imagery readable, and flash the map
 * blank on every toggle. Markers are DOM overlays, so they are untouched either
 * way.
 *
 * The layer goes in beneath the first road, building or label layer, so it
 * covers the style's own land, landuse and water fills — nothing to hide there
 * — while roads, borders and names draw on top of the photo.
 */
function addSatelliteLayer() {
  if (!map || map.getSource(SATELLITE_ID)) return;
  const config = useRuntimeConfig().public;

  map.addSource(SATELLITE_ID, {
    type: "raster",
    tiles: [config.mapSatelliteUrl as string],
    tileSize: 256,
    maxzoom: 19,
    attribution: config.mapSatelliteAttribution as string,
  });

  const beforeId = map
    .getStyle()
    .layers.find(
      (layer) =>
        layer.type === "symbol" ||
        ("source-layer" in layer &&
          (layer["source-layer"] === "transportation" ||
            layer["source-layer"] === "building")),
    )?.id;

  // Added hidden; applyBasemap() decides. A hidden layer requests no tiles, so
  // the imagery host is never contacted unless someone switches it on.
  map.addLayer(
    {
      id: SATELLITE_ID,
      type: "raster",
      source: SATELLITE_ID,
      layout: { visibility: "none" },
    },
    beforeId,
  );

  applyBasemap();
}

function applyBasemap() {
  if (!map?.getLayer(SATELLITE_ID)) return;
  const satellite = basemap.value === "satellite";
  map.setLayoutProperty(
    SATELLITE_ID,
    "visibility",
    satellite ? "visible" : "none",
  );

  // Building footprints sit above the roads in the style, and flat grey (or
  // extruded) blocks on top of a photo of the same buildings just hide them.
  for (const layer of map.getStyle().layers) {
    if ("source-layer" in layer && layer["source-layer"] === "building") {
      map.setLayoutProperty(
        layer.id,
        "visibility",
        satellite ? "none" : "visible",
      );
    }
  }
}

watch(basemap, applyBasemap);

// ── Camera ────────────────────────────────────────────────────────────────────

function fitToProposals() {
  if (!map || props.proposals.length === 0) return;

  // A single proposal produces a zero-area bounds, which fitBounds resolves to
  // maximum zoom — so centre on it at a sane zoom instead.
  if (props.proposals.length === 1) {
    const only = props.proposals[0]!;
    map.easeTo({ center: [only.lng, only.lat], zoom: 5 });
    return;
  }

  const bounds = new LngLatBounds();
  for (const p of props.proposals) bounds.extend([p.lng, p.lat]);
  map.fitBounds(bounds, { padding: 64, maxZoom: 6, duration: 600 });
}

/**
 * Move the camera to a search result. A place's own bounding box frames a city
 * or a region far better than any fixed zoom could, but the API omits it for
 * point features (and for boxes too wide to be worth zooming to), so fall back
 * to flying to the coordinate.
 */
function flyToPlace(place: PlaceResult) {
  if (!map) return;
  if (place.bbox) {
    const [minLng, minLat, maxLng, maxLat] = place.bbox;
    map.fitBounds(new LngLatBounds([minLng, minLat], [maxLng, maxLat]), {
      padding: 64,
      maxZoom: 14,
      duration: 800,
    });
    return;
  }
  map.flyTo({ center: [place.lng, place.lat], zoom: 11, duration: 800 });
}

// In pick mode a search doubles as a way to place the proposal: dropping the
// pin on the result saves a click, and it stays draggable for a nudge.
function onSearchPick(place: PlaceResult) {
  flyToPlace(place);
  if (!props.pickMode) return;
  const coords = { lat: place.lat, lng: place.lng };
  setDraft(coords);
  emit("pick", coords);
  emit("place", place);
}

// ── Draft marker (pick mode) ──────────────────────────────────────────────────

function setDraft(coords: { lat: number; lng: number }) {
  if (!map) return;
  if (draftMarker) {
    draftMarker.setLngLat([coords.lng, coords.lat]);
    return;
  }
  const el = document.createElement("div");
  el.className =
    "w-6 h-6 rounded-full bg-primary-600 ring-4 ring-primary-300 shadow-lg";
  draftMarker = new Marker({ element: el, draggable: true })
    .setLngLat([coords.lng, coords.lat])
    .addTo(map);
  // Dragging lets you nudge the point without re-clicking.
  draftMarker.on("dragend", () => {
    const { lat, lng } = draftMarker!.getLngLat();
    emit("pick", { lat, lng });
  });
}

// ── Lifecycle ─────────────────────────────────────────────────────────────────

onMounted(() => {
  if (!container.value) return;

  map = new MapLibreMap({
    container: container.value,
    style: useRuntimeConfig().public.mapStyleUrl as string,
    center: [10, 30],
    zoom: 1.2,
    attributionControl: { compact: true },
  });

  map.addControl(new NavigationControl({ showCompass: false }), "top-right");

  // 'style.load' rather than 'load': the layer only needs the style, not the
  // first batch of vector tiles, so the toggle works as soon as there is a map.
  map.on("style.load", addSatelliteLayer);

  // Tiles come from a host outside the VPS, so treat unreachable as expected,
  // not exceptional: the parent falls back to manual coordinate entry. Only a
  // failure before the style loads is fatal — a single missing tile mid-pan
  // also fires 'error' and must not blank a working map. The satellite layer
  // is only ever added after the style has loaded, so an unreachable imagery
  // host lands on the non-fatal side: the photo is missing, the map still works.
  map.on("error", () => {
    if (!map?.isStyleLoaded()) tileError.value = true;
  });

  // Deliberately NOT deferred to map.on('load'). Markers are DOM overlays
  // positioned from the map's transform, which exists as soon as the Map is
  // constructed — they never needed the style at all. Waiting on 'load' made
  // the pins depend on the tile host: if that event is slow or never arrives,
  // the basemap paints but the map stays permanently empty.
  syncMarkers();
  fitToProposals();
  syncPings();
  if (props.draft) setDraft(props.draft);

  // The off-screen chips are recomputed when the camera settles rather than on
  // every frame of a pan — the list only ever changes at the edges.
  map.on("moveend", () => viewportVersion.value++);
  map.on("zoomend", () => viewportVersion.value++);
  viewportVersion.value++;

  container.value.addEventListener("pointerdown", onPointerDown);
  container.value.addEventListener("pointermove", onPointerMove);
  container.value.addEventListener("pointerup", cancelPress);
  container.value.addEventListener("pointercancel", cancelPress);
  container.value.addEventListener("pointerleave", cancelPress);
  // Android fires a context menu on the same long press; without this the
  // browser's own menu lands on top of the ping.
  container.value.addEventListener("contextmenu", onContextMenu);

  map.on("click", (e) => {
    if (swallowNextClick) {
      swallowNextClick = false;
      return;
    }
    if (pingArmed.value) {
      emit("ping", { lat: e.lngLat.lat, lng: e.lngLat.lng });
      pingArmed.value = false;
      return;
    }
    if (props.pickMode) {
      const coords = { lat: e.lngLat.lat, lng: e.lngLat.lng };
      setDraft(coords);
      emit("pick", coords);
      return;
    }
    // Marker clicks stopPropagation, so reaching here means empty map was
    // clicked — the conventional way to dismiss a selection.
    if (props.selectedId) emit("deselect");
  });

  if (props.pickMode) map.getCanvas().style.cursor = "crosshair";

  watch(pingArmed, (armed) => {
    if (!map || props.pickMode) return;
    map.getCanvas().style.cursor = armed ? "crosshair" : "";
  });

  // Escape clears the selection too, but only when no dialog is open, so it
  // doesn't fire alongside a modal closing on the same keypress.
  onEscape = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    if (document.querySelector('[role="dialog"]')) return;
    if (pingArmed.value) {
      pingArmed.value = false;
      return;
    }
    if (props.pickMode || !props.selectedId) return;
    emit("deselect");
  };
  window.addEventListener("keydown", onEscape);

  // MapLibre doesn't watch its own container. In the split view the map's width
  // changes when panels open, and inside a modal it mounts at zero size — both
  // leave a stretched or blank canvas without an explicit resize().
  resizeObserver = new ResizeObserver(() => {
    map?.resize();
    viewportVersion.value++;
  });
  resizeObserver.observe(container.value);
});

onBeforeUnmount(() => {
  if (onEscape) window.removeEventListener("keydown", onEscape);
  onEscape = null;
  cancelPress();
  if (container.value) {
    container.value.removeEventListener("pointerdown", onPointerDown);
    container.value.removeEventListener("pointermove", onPointerMove);
    container.value.removeEventListener("pointerup", cancelPress);
    container.value.removeEventListener("pointercancel", cancelPress);
    container.value.removeEventListener("pointerleave", cancelPress);
    container.value.removeEventListener("contextmenu", onContextMenu);
  }
  resizeObserver?.disconnect();
  resizeObserver = null;
  clearPings();
  clearMarkers();
  draftMarker?.remove();
  draftMarker = null;
  // Without remove() each list→detail→list round trip leaks a WebGL context;
  // browsers cap them (~16) and maps then silently stop rendering.
  map?.remove();
  map = null;
});

// ── Reactivity ────────────────────────────────────────────────────────────────

watch(
  () => props.proposals,
  () => {
    if (!map) return;
    if (syncMarkers()) fitToProposals();
  },
  { deep: true },
);

watch(
  () => props.pings,
  () => {
    syncPings();
    // A ping that arrives while the camera is still is otherwise never tested
    // against the viewport, so it would never produce a chip.
    viewportVersion.value++;
  },
  { deep: true },
);

// The draft is written by the search box and by the parent's manual lat/lng
// fallback, not just by clicking the map, so the pin has to follow the prop
// rather than only being read once on mount.
watch(
  () => props.draft,
  (draft) => {
    if (draft) setDraft(draft);
  },
);

watch(
  () => props.selectedId,
  (id) => {
    // Restyle every marker so the previously-selected one shrinks back. This
    // always runs — turning off following suppresses the camera move only, so
    // the selected pin is still visibly highlighted where it sits.
    for (const proposal of props.proposals) {
      const el = markers.get(proposal.id)?.getElement();
      if (el) applyMarkerStyle(el, proposal);
    }

    if (!followSelection.value) return;

    const selected = props.proposals.find((p) => p.id === id);
    if (selected && map) {
      map.easeTo({ center: [selected.lng, selected.lat], duration: 500 });
    } else if (!id) {
      // Selection cleared: pull back to the view that shows every proposal, the
      // same framing the map opens with. Gated on the follow preference like the
      // zoom-in is, since both are automatic camera moves — the explicit
      // "Show all" button below always reframes regardless.
      fitToProposals();
    }
  },
);

/** Explicit reset: clear any selection and reframe to show every proposal. */
function showAll() {
  if (props.selectedId) emit("deselect");
  fitToProposals();
}

defineExpose({ tileError, flyToPlace });
</script>

<template>
  <!-- `isolate` keeps the WebGL canvas and everything drawn over it in one
       stacking context, so an overlay elsewhere on the page cannot end up
       sharing a compositing layer with the map. -->
  <div class="relative w-full isolate" :style="{ height }">
    <div ref="container" class="w-full h-full rounded-xl overflow-hidden" />

    <div
      v-if="tileError"
      class="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-gray-50 dark:bg-gray-900 text-center px-6"
    >
      <UIcon name="i-lucide-map-pin-off" class="w-8 h-8 text-gray-400" />
      <p class="text-sm font-medium">Map unavailable</p>
      <p class="text-xs text-gray-500 max-w-xs">
        The tile server could not be reached. Coordinates still work — enter
        them manually below.
      </p>
    </div>

    <div
      v-else-if="pickMode"
      class="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-black/70 text-white text-xs pointer-events-none"
    >
      Click the map to place your proposal
    </div>

    <!-- Search box, then the map controls. Hidden wholesale on a tile error:
         there is no basemap to fly, and the parent's manual coordinate inputs
         are the fallback there. The controls are only meaningful where there is
         a selection to follow, so they alone drop out in pick mode. State is
         shown with plain elements rather than icons so the controls still read
         correctly if the icon set fails to load. -->
    <!-- right-14 on phones so the full-width search field stops short of the
         zoom controls in the top-right corner. -->
    <div
      v-if="!tileError"
      class="absolute top-3 left-3 right-14 sm:right-auto z-10 flex flex-col items-start gap-2"
    >
      <VacationsMapSearch @pick="onSearchPick" />

      <div v-if="!pickMode" class="flex flex-wrap items-center gap-2">
        <button
          v-if="canPing"
          type="button"
          class="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium shadow ring-1 transition-colors"
          :class="
            pingArmed
              ? 'bg-amber-500 text-white ring-amber-500 hover:bg-amber-600'
              : 'bg-white/90 hover:bg-white ring-gray-200 dark:bg-gray-900/90 dark:hover:bg-gray-900 dark:ring-gray-700'
          "
          :aria-pressed="pingArmed"
          title="Point everyone at a spot without proposing it. You can also press and hold the map."
          @click="pingArmed = !pingArmed"
        >
          <UIcon name="i-lucide-radar" class="w-3.5 h-3.5" />
          {{ pingArmed ? "Tap the map" : "Ping" }}
        </button>

        <button
          v-if="proposals.length > 0"
          type="button"
          class="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium shadow ring-1 transition-colors bg-white/90 hover:bg-white ring-gray-200 dark:bg-gray-900/90 dark:hover:bg-gray-900 dark:ring-gray-700"
          :title="
            selectedId
              ? 'Clear the selection and zoom out to show every proposal'
              : 'Zoom out to show every proposal'
          "
          @click="showAll"
        >
          {{ selectedId ? "Show all" : "Reset view" }}
        </button>

        <button
          type="button"
          class="flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium shadow ring-1 transition-colors bg-white/90 hover:bg-white ring-gray-200 dark:bg-gray-900/90 dark:hover:bg-gray-900 dark:ring-gray-700"
          :aria-pressed="followSelection"
          :title="
            followSelection
              ? 'The map recentres when you select a proposal. Click to stop it.'
              : 'The map stays put when you select a proposal. Click to follow again.'
          "
          @click="followSelection = !followSelection"
        >
          <span
            class="w-3 h-3 rounded-full border-2 flex-shrink-0 transition-colors"
            :class="
              followSelection
                ? 'bg-primary-500 border-primary-500'
                : 'border-gray-400 dark:border-gray-500'
            "
          />
          Follow selection
        </button>
      </div>
    </div>

    <!-- Basemap toggle, bottom-right with the other map chrome, lifted clear
         of the compact attribution button in the corner. The icon shows what
         is on screen now; the filled primary state repeats it, so the toggle
         still reads if the icon set fails to load. Kept in pick mode: spotting
         the right building or beach is half of placing a proposal. -->
    <button
      v-if="!tileError"
      type="button"
      class="absolute bottom-10 right-2.5 z-10 flex h-9 w-9 items-center justify-center rounded-lg shadow ring-1 transition-colors"
      :class="
        basemap === 'satellite'
          ? 'bg-primary-500 text-white ring-primary-500 hover:bg-primary-600'
          : 'bg-white/90 hover:bg-white ring-gray-200 text-gray-700 dark:bg-gray-900/90 dark:hover:bg-gray-900 dark:ring-gray-700 dark:text-gray-200'
      "
      :aria-pressed="basemap === 'satellite'"
      :aria-label="
        basemap === 'satellite' ? 'Satellite view on' : 'Satellite view off'
      "
      :title="
        basemap === 'satellite'
          ? 'Showing satellite imagery. Click for the street map.'
          : 'Showing the street map. Click for satellite imagery.'
      "
      @click="basemap = basemap === 'satellite' ? 'map' : 'satellite'"
    >
      <UIcon
        :name="basemap === 'satellite' ? 'i-lucide-satellite' : 'i-lucide-map'"
        class="w-4.5 h-4.5"
      />
    </button>

    <!-- Off-screen pings. A ping deliberately never moves anyone's camera, so
         one that landed outside the view says who and roughly which way, and
         leaves the decision to look to the reader. Sized for a thumb: these are
         the one control on the map that appears without being asked for. The
         row stops 3.5rem short of either edge so, centred, it can never run
         under the basemap toggle in the bottom-right corner. -->
    <div
      v-if="!tileError && chipPings.length"
      class="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex max-w-[calc(100%-7rem)] flex-wrap justify-center gap-1.5"
    >
      <button
        v-for="ping in chipPings"
        :key="ping.id"
        type="button"
        class="flex min-h-11 items-center gap-1.5 rounded-full bg-amber-500 px-3.5 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-amber-600"
        @click="flyToPing(ping)"
      >
        <span class="text-sm leading-none">{{ arrowTo(ping) }}</span>
        {{ ping.isSelf ? "You" : ping.username }} pinged
      </button>
      <span
        v-if="extraChips"
        class="flex min-h-11 items-center rounded-full bg-amber-500/90 px-3 text-xs font-semibold text-white shadow-lg"
        >+{{ extraChips }}</span
      >
    </div>
  </div>
</template>
