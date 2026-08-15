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
import type { Proposal } from '~/composables/useVacations'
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
  select: [id: string]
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
  const pin = document.createElement('button')
  pin.type = 'button'
  pin.dataset['pin'] = proposal.id
  pin.title = proposalTitle(proposal)
  pin.addEventListener('click', (e) => {
    e.stopPropagation() // don't let pick-mode also register a map click
    emit('select', proposal.id)
  })
  wrapper.appendChild(pin)
  applyMarkerStyle(wrapper, proposal)
  return wrapper
}

function applyMarkerStyle(wrapper: HTMLElement, proposal: Proposal) {
  const pin = wrapper.querySelector('button')
  if (!pin) return

  const selected = props.selectedId === proposal.id
  const locked = props.lockedProposalId === proposal.id
  const score = netScore(proposal)

  const tone = locked
    ? 'bg-primary-600 ring-primary-300'
    : score > 0
      ? 'bg-green-600 ring-green-300'
      : score < 0
        ? 'bg-red-600 ring-red-300'
        : 'bg-gray-600 ring-gray-300'

  pin.className = [
    'flex items-center justify-center rounded-full text-white font-semibold cursor-pointer',
    'shadow-md transition-all tabular-nums',
    selected ? 'w-10 h-10 text-sm ring-4 z-10' : 'w-8 h-8 text-xs ring-2',
    tone,
  ].join(' ')

  pin.textContent = locked ? '★' : score > 0 ? `+${score}` : String(score)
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
    if (!props.pickMode) return
    const coords = { lat: e.lngLat.lat, lng: e.lngLat.lng }
    setDraft(coords)
    emit('pick', coords)
  })

  if (props.pickMode) map.getCanvas().style.cursor = 'crosshair'

  // MapLibre doesn't watch its own container. In the split view the map's width
  // changes when panels open, and inside a modal it mounts at zero size — both
  // leave a stretched or blank canvas without an explicit resize().
  resizeObserver = new ResizeObserver(() => map?.resize())
  resizeObserver.observe(container.value)
})

onBeforeUnmount(() => {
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
})

defineExpose({ tileError })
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

    <!-- Only meaningful where there is a selection to follow, so not in pick
         mode. The state dot is a plain element rather than an icon so the
         control still reads correctly if the icon set fails to load. -->
    <button
      v-if="!tileError && !pickMode"
      type="button"
      class="absolute top-3 left-3 z-10 flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium shadow ring-1 transition-colors bg-white/90 hover:bg-white ring-gray-200 dark:bg-gray-900/90 dark:hover:bg-gray-900 dark:ring-gray-700"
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
</template>
