<script setup lang="ts">
// Client-only: maplibre-gl touches `window` at import time, so an SSR pass
// crashes. The .client suffix keeps it out of the server bundle entirely —
// same convention as AppChart.client.vue / RichTextEditor.client.vue.
//
// COORDINATE ORDER: MapLibre is [lng, lat] everywhere; our API is { lat, lng }.
// Every crossing between the two is swapped explicitly below.
// maplibre-gl v6 has no default export, and its `Map` would shadow the built-in
// Map used for the marker index — hence the aliased named imports.
import {
  MapLibreMap,
  Marker,
  LngLatBounds,
  NavigationControl,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { PlaceResult, Proposal } from '~/composables/useVacations'
import { netScore, proposalTitle, useMapFollowSelection } from '~/composables/useVacations'

const props = withDefaults(defineProps<{
  proposals?: Proposal[]
  selectedId?: string | null
  lockedProposalId?: string | null
  /** Click-to-drop mode for the proposal picker. */
  pickMode?: boolean
  /** Pre-existing draft point in pick mode, e.g. when reopening the modal. */
  draft?: { lat: number, lng: number } | null
  height?: string
}>(), {
  proposals: () => [],
  selectedId: null,
  lockedProposalId: null,
  pickMode: false,
  draft: null,
  height: '100%',
})

const emit = defineEmits<{
  pick: [coords: { lat: number, lng: number }]
  /** A search result was chosen in pick mode — carries the place's name so the
   *  proposal form can offer it as a label. */
  place: [place: PlaceResult]
  select: [id: string]
  deselect: []
}>()

const container = ref<HTMLDivElement | null>(null)
/** Set when the style/tiles fail — the parent swaps in manual lat/lng inputs. */
const tileError = ref(false)
/** Session-scoped display preference; see useMapFollowSelection(). */
const followSelection = useMapFollowSelection()

let map: MapLibreMap | null = null
let markers = new Map<string, Marker>()
let draftMarker: Marker | null = null
let resizeObserver: ResizeObserver | null = null
let onEscape: ((e: KeyboardEvent) => void) | null = null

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
  const wrapper = document.createElement('div')

  // An inner relative box holds the pin, so the name label can be positioned
  // absolutely against it. The label must not affect the wrapper's size:
  // MapLibre anchors the marker on the element's centre, so a label that grew
  // the box would drag the pin off its actual coordinate.
  const inner = document.createElement('div')
  inner.className = 'relative inline-flex'

  const pin = document.createElement('button')
  pin.type = 'button'
  pin.dataset['pin'] = proposal.id
  pin.title = proposalTitle(proposal)
  pin.addEventListener('click', (e) => {
    e.stopPropagation() // don't let the map's own click handler also fire
    // Clicking the pin that is already selected clears it, so the same gesture
    // that selects also undoes it.
    if (props.selectedId === proposal.id) emit('deselect')
    else emit('select', proposal.id)
  })

  const label = document.createElement('span')
  label.dataset['label'] = proposal.id
  label.textContent = proposalTitle(proposal)

  inner.appendChild(pin)
  inner.appendChild(label)
  wrapper.appendChild(inner)
  applyMarkerStyle(wrapper, proposal)
  return wrapper
}

function applyMarkerStyle(wrapper: HTMLElement, proposal: Proposal) {
  const pin = wrapper.querySelector('button')
  const label = wrapper.querySelector<HTMLElement>('[data-label]')
  if (!pin) return

  const selected = props.selectedId === proposal.id
  const locked = props.lockedProposalId === proposal.id
  const anySelected = props.selectedId !== null && props.selectedId !== undefined
  const score = netScore(proposal)

  const tone = locked
    ? 'bg-primary-600'
    : score > 0
      ? 'bg-green-600'
      : score < 0
        ? 'bg-red-600'
        : 'bg-gray-600'

  // Selection is carried by three reinforcing cues rather than size alone,
  // which was too easy to lose against a busy basemap:
  //   1. every other pin recedes (dimmed and desaturated), so the selected one
  //      is the only fully saturated thing on the map;
  //   2. the selected pin gets a thick white collar and a deep shadow, which
  //      separates it from terrain and roads at any zoom;
  //   3. it lifts slightly and rises above its neighbours.
  const recede = anySelected && !selected
  wrapper.style.zIndex = selected ? '20' : '1'

  pin.className = [
    'flex items-center justify-center rounded-full text-white font-semibold cursor-pointer',
    'tabular-nums transition-all duration-200 ring-white dark:ring-gray-900',
    selected
      ? 'w-11 h-11 text-sm ring-4 shadow-xl -translate-y-0.5 scale-105'
      : 'w-8 h-8 text-xs ring-2 shadow-md',
    recede ? 'opacity-45 saturate-50' : 'opacity-100',
    tone,
  ].join(' ')

  pin.textContent = locked ? '★' : score > 0 ? `+${score}` : String(score)

  // The name only appears for the selected pin — it says which proposal you are
  // looking at without needing to match a colour back to the list. It sits to
  // the right normally, but flips to the left for a pin near the right edge so
  // the name isn't clipped off the map.
  if (label) {
    let side = 'left-full ml-2'
    if (selected && map) {
      const width = map.getContainer().clientWidth
      const { x } = map.project([proposal.lng, proposal.lat])
      if (x > width - 180) side = 'right-full mr-2'
    }
    label.className = [
      'absolute top-1/2 -translate-y-1/2 whitespace-nowrap pointer-events-none',
      'rounded-md px-2 py-1 text-xs font-medium shadow-lg transition-opacity duration-200',
      'bg-white/95 text-gray-900 ring-1 ring-black/10',
      'dark:bg-gray-900/95 dark:text-white dark:ring-white/15',
      side,
      selected ? 'opacity-100' : 'opacity-0',
    ].join(' ')
  }
}

function clearMarkers() {
  markers.forEach(m => m.remove())
  markers = new Map()
}

function renderMarkers() {
  if (!map) return
  clearMarkers()
  for (const proposal of props.proposals) {
    const marker = new Marker({ element: buildMarkerEl(proposal) })
      .setLngLat([proposal.lng, proposal.lat])
      .addTo(map)
    markers.set(proposal.id, marker)
  }
}

// ── Camera ────────────────────────────────────────────────────────────────────

function fitToProposals() {
  if (!map || props.proposals.length === 0) return

  // A single proposal produces a zero-area bounds, which fitBounds resolves to
  // maximum zoom — so centre on it at a sane zoom instead.
  if (props.proposals.length === 1) {
    const only = props.proposals[0]!
    map.easeTo({ center: [only.lng, only.lat], zoom: 5 })
    return
  }

  const bounds = new LngLatBounds()
  for (const p of props.proposals) bounds.extend([p.lng, p.lat])
  map.fitBounds(bounds, { padding: 64, maxZoom: 6, duration: 600 })
}

/**
 * Move the camera to a search result. A place's own bounding box frames a city
 * or a region far better than any fixed zoom could, but the API omits it for
 * point features (and for boxes too wide to be worth zooming to), so fall back
 * to flying to the coordinate.
 */
function flyToPlace(place: PlaceResult) {
  if (!map) return
  if (place.bbox) {
    const [minLng, minLat, maxLng, maxLat] = place.bbox
    map.fitBounds(new LngLatBounds([minLng, minLat], [maxLng, maxLat]), {
      padding: 64,
      maxZoom: 14,
      duration: 800,
    })
    return
  }
  map.flyTo({ center: [place.lng, place.lat], zoom: 11, duration: 800 })
}

/**
 * The search dropdown is a DOM overlay above MapLibre's WebGL canvas, and
 * Chrome does not reliably repaint the canvas region it covered when it
 * unmounts — leaving a ghost rectangle of the dropdown's background until the
 * next map render. Panning cleared it, which is what identified the cause;
 * asking MapLibre for a frame does the same without waiting for user input.
 */
function repaintMap() {
  map?.triggerRepaint()
}

// In pick mode a search doubles as a way to place the proposal: dropping the
// pin on the result saves a click, and it stays draggable for a nudge.
function onSearchPick(place: PlaceResult) {
  flyToPlace(place)
  if (!props.pickMode) return
  const coords = { lat: place.lat, lng: place.lng }
  setDraft(coords)
  emit('pick', coords)
  emit('place', place)
}

// ── Draft marker (pick mode) ──────────────────────────────────────────────────

function setDraft(coords: { lat: number, lng: number }) {
  if (!map) return
  if (draftMarker) {
    draftMarker.setLngLat([coords.lng, coords.lat])
    return
  }
  const el = document.createElement('div')
  el.className = 'w-6 h-6 rounded-full bg-primary-600 ring-4 ring-primary-300 shadow-lg'
  draftMarker = new Marker({ element: el, draggable: true })
    .setLngLat([coords.lng, coords.lat])
    .addTo(map)
  // Dragging lets you nudge the point without re-clicking.
  draftMarker.on('dragend', () => {
    const { lat, lng } = draftMarker!.getLngLat()
    emit('pick', { lat, lng })
  })
}

// ── Lifecycle ─────────────────────────────────────────────────────────────────

onMounted(() => {
  if (!container.value) return

  map = new MapLibreMap({
    container: container.value,
    style: useRuntimeConfig().public.mapStyleUrl as string,
    center: [10, 30],
    zoom: 1.2,
    attributionControl: { compact: true },
  })

  map.addControl(new NavigationControl({ showCompass: false }), 'top-right')

  // Tiles come from a host outside the VPS, so treat unreachable as expected,
  // not exceptional: the parent falls back to manual coordinate entry. Only a
  // failure before the style loads is fatal — a single missing tile mid-pan
  // also fires 'error' and must not blank a working map.
  map.on('error', () => {
    if (!map?.isStyleLoaded()) tileError.value = true
  })

  // Deliberately NOT deferred to map.on('load'). Markers are DOM overlays
  // positioned from the map's transform, which exists as soon as the Map is
  // constructed — they never needed the style at all. Waiting on 'load' made
  // the pins depend on the tile host: if that event is slow or never arrives,
  // the basemap paints but the map stays permanently empty.
  renderMarkers()
  fitToProposals()
  if (props.draft) setDraft(props.draft)

  map.on('click', (e) => {
    if (props.pickMode) {
      const coords = { lat: e.lngLat.lat, lng: e.lngLat.lng }
      setDraft(coords)
      emit('pick', coords)
      return
    }
    // Marker clicks stopPropagation, so reaching here means empty map was
    // clicked — the conventional way to dismiss a selection.
    if (props.selectedId) emit('deselect')
  })

  if (props.pickMode) map.getCanvas().style.cursor = 'crosshair'

  // Escape clears the selection too, but only when no dialog is open, so it
  // doesn't fire alongside a modal closing on the same keypress.
  onEscape = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || props.pickMode || !props.selectedId) return
    if (document.querySelector('[role="dialog"]')) return
    emit('deselect')
  }
  window.addEventListener('keydown', onEscape)

  // MapLibre doesn't watch its own container. In the split view the map's width
  // changes when panels open, and inside a modal it mounts at zero size — both
  // leave a stretched or blank canvas without an explicit resize().
  resizeObserver = new ResizeObserver(() => map?.resize())
  resizeObserver.observe(container.value)
})

onBeforeUnmount(() => {
  if (onEscape) window.removeEventListener('keydown', onEscape)
  onEscape = null
  resizeObserver?.disconnect()
  resizeObserver = null
  clearMarkers()
  draftMarker?.remove()
  draftMarker = null
  // Without remove() each list→detail→list round trip leaks a WebGL context;
  // browsers cap them (~16) and maps then silently stop rendering.
  map?.remove()
  map = null
})

// ── Reactivity ────────────────────────────────────────────────────────────────

watch(() => props.proposals, () => {
  if (!map) return
  renderMarkers()
  fitToProposals()
}, { deep: true })

// The draft is written by the search box and by the parent's manual lat/lng
// fallback, not just by clicking the map, so the pin has to follow the prop
// rather than only being read once on mount.
watch(() => props.draft, (draft) => {
  if (draft) setDraft(draft)
})

watch(() => props.selectedId, (id) => {
  // Restyle every marker so the previously-selected one shrinks back. This
  // always runs — turning off following suppresses the camera move only, so
  // the selected pin is still visibly highlighted where it sits.
  for (const proposal of props.proposals) {
    const el = markers.get(proposal.id)?.getElement()
    if (el) applyMarkerStyle(el, proposal)
  }

  if (!followSelection.value) return

  const selected = props.proposals.find(p => p.id === id)
  if (selected && map) {
    map.easeTo({ center: [selected.lng, selected.lat], duration: 500 })
  }
  else if (!id) {
    // Selection cleared: pull back to the view that shows every proposal, the
    // same framing the map opens with. Gated on the follow preference like the
    // zoom-in is, since both are automatic camera moves — the explicit
    // "Show all" button below always reframes regardless.
    fitToProposals()
  }
})

/** Explicit reset: clear any selection and reframe to show every proposal. */
function showAll() {
  if (props.selectedId) emit('deselect')
  fitToProposals()
}

defineExpose({ tileError, flyToPlace })
</script>

<template>
  <div class="relative w-full" :style="{ height }">
    <div ref="container" class="w-full h-full rounded-xl overflow-hidden" />

    <div
      v-if="tileError"
      class="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-gray-50 dark:bg-gray-900 text-center px-6"
    >
      <UIcon name="i-lucide-map-off" class="w-8 h-8 text-gray-400" />
      <p class="text-sm font-medium">
        Map unavailable
      </p>
      <p class="text-xs text-gray-500 max-w-xs">
        The tile server could not be reached. Coordinates still work — enter them
        manually below.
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
    <div v-if="!tileError" class="absolute top-3 left-3 z-10 flex flex-col items-start gap-2">
      <VacationsMapSearch @pick="onSearchPick" @overlay-toggle="repaintMap" />

      <div v-if="!pickMode" class="flex items-center gap-2">
        <button
          v-if="proposals.length > 0"
          type="button"
          class="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium shadow ring-1 transition-colors bg-white/90 hover:bg-white ring-gray-200 dark:bg-gray-900/90 dark:hover:bg-gray-900 dark:ring-gray-700"
          :title="selectedId
            ? 'Clear the selection and zoom out to show every proposal'
            : 'Zoom out to show every proposal'"
          @click="showAll"
        >
          {{ selectedId ? 'Show all' : 'Reset view' }}
        </button>

        <button
          type="button"
          class="flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium shadow ring-1 transition-colors bg-white/90 hover:bg-white ring-gray-200 dark:bg-gray-900/90 dark:hover:bg-gray-900 dark:ring-gray-700"
          :aria-pressed="followSelection"
          :title="followSelection
            ? 'The map recentres when you select a proposal. Click to stop it.'
            : 'The map stays put when you select a proposal. Click to follow again.'"
          @click="followSelection = !followSelection"
        >
          <span
            class="w-3 h-3 rounded-full border-2 flex-shrink-0 transition-colors"
            :class="followSelection
              ? 'bg-primary-500 border-primary-500'
              : 'border-gray-400 dark:border-gray-500'"
          />
          Follow selection
        </button>
      </div>
    </div>
  </div>
</template>
