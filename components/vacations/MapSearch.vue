<script setup lang="ts">
import type { PlaceResult } from '~/composables/useVacations'
import { useVacations } from '~/composables/useVacations'

const emit = defineEmits<{
  pick: [place: PlaceResult]
}>()

const { searchPlaces } = useVacations()

const query = ref('')
const results = ref<PlaceResult[]>([])
const open = ref(false)
const loading = ref(false)
/** Set when the geocoder itself is unreachable (503) — deliberately distinct
 *  from "no matches", since the two need different reactions from the user. */
const failed = ref(false)
const activeIndex = ref(-1)

const root = ref<HTMLDivElement | null>(null)
const menu = ref<HTMLDivElement | null>(null)

// The dropdown is teleported to <body> and positioned by hand rather than
// being an absolutely-positioned child of the map overlay.
//
// As a sibling of MapLibre's WebGL canvas it was a scrollable, shadowed layer
// in the same stacking context as a canvas that repaints on every pan and
// flyTo, and Chrome would sometimes composite it at a stale position — a ghost
// copy of the dropdown, painted bottom-left of the map, with nothing in the DOM
// to explain it. Teleporting takes it out of that subtree entirely, which is
// what dropdown libraries do for the same reason.
//
// position: fixed means the coordinates are viewport-relative, so no ancestor
// transform or stacking context can shift it.
const menuStyle = ref<Record<string, string>>({})

function positionMenu() {
  const el = root.value
  if (!el) return
  const r = el.getBoundingClientRect()
  menuStyle.value = {
    position: 'fixed',
    top: `${r.bottom + 4}px`,
    left: `${r.left}px`,
    width: `${r.width}px`,
  }
}

// flush: 'post' so the input has its final layout before we measure it.
watch(open, (isOpen) => {
  if (isOpen) positionMenu()
}, { flush: 'post' })

function onReposition() {
  if (open.value) positionMenu()
}

/** Matches the server-side @MinLength(2) on the query, so we never fire a
 *  request the API would reject anyway. */
const MIN_QUERY = 2

// Debounce + abort, the same shape as the user search in pages/admin/
// notifications.vue — it is the only remote type-ahead in the app. Without the
// abort, a slow early keystroke can land after a fast later one and overwrite
// the newer results.
let timer: ReturnType<typeof setTimeout> | null = null
let abort: AbortController | null = null

watch(query, (q) => {
  if (timer) clearTimeout(timer)
  abort?.abort()
  failed.value = false

  if (q.trim().length < MIN_QUERY) {
    results.value = []
    loading.value = false
    open.value = false
    return
  }

  open.value = true
  loading.value = true
  timer = setTimeout(async () => {
    abort = new AbortController()
    try {
      results.value = await searchPlaces(q.trim(), abort.signal)
      activeIndex.value = results.value.length > 0 ? 0 : -1
    }
    catch (err: unknown) {
      // An aborted request is the expected path on every keystroke, not a
      // failure — leave the previous results and the error flag alone.
      if ((err as { name?: string })?.name === 'AbortError') return
      results.value = []
      failed.value = true
    }
    finally {
      if (!abort?.signal.aborted) loading.value = false
    }
  }, 300)
})

function choose(place: PlaceResult) {
  emit('pick', place)
  // Keep the text so the box reads as "showing results for X", but drop the
  // dropdown — the map has moved and it would only cover it.
  close()
}

function close() {
  open.value = false
  activeIndex.value = -1
}

function move(delta: number) {
  if (!open.value || results.value.length === 0) return
  const next = activeIndex.value + delta
  activeIndex.value = (next + results.value.length) % results.value.length
}

function onEnter() {
  const place = results.value[activeIndex.value]
  if (place) choose(place)
}

/** Re-opening on focus lets you get back to results you dismissed without
 *  retyping the query. */
function onFocus() {
  if (results.value.length > 0 || failed.value) open.value = true
}

function clear() {
  query.value = ''
  results.value = []
  close()
}

// Clicking the map (or anywhere else) dismisses the dropdown. Registered on the
// document because the map canvas is a sibling, not a child, of this component.
// The menu is teleported out of `root`, so it has to be checked separately —
// otherwise pointerdown would close the dropdown before the click that picks a
// result could land on it.
function onDocumentPointerDown(e: PointerEvent) {
  const target = e.target as Node
  if (root.value?.contains(target) || menu.value?.contains(target)) return
  close()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown)
  // Capture phase: the page and the proposal modal both scroll in containers
  // that do not bubble a scroll event to window.
  window.addEventListener('scroll', onReposition, true)
  window.addEventListener('resize', onReposition)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  window.removeEventListener('scroll', onReposition, true)
  window.removeEventListener('resize', onReposition)
  if (timer) clearTimeout(timer)
  abort?.abort()
})
</script>

<template>
  <div ref="root" class="relative w-64 sm:w-72">
    <UInput
      v-model="query"
      placeholder="Search for a place…"
      icon="i-lucide-search"
      size="sm"
      class="w-full"
      :ui="{ base: 'bg-white/95 dark:bg-gray-900/95 shadow' }"
      @focus="onFocus"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="onEnter"
      @keydown.esc.stop.prevent="query ? clear() : close()"
    >
      <template #trailing>
        <UIcon v-if="loading" name="i-lucide-loader-circle" class="w-4 h-4 animate-spin text-gray-400" />
        <button
          v-else-if="query"
          type="button"
          class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          aria-label="Clear search"
          @click="clear"
        >
          <UIcon name="i-lucide-x" class="w-4 h-4" />
        </button>
      </template>
    </UInput>

    <!-- Teleported to body: see positionMenu(). TripMap is a .client component,
         so this never renders during SSR. -->
    <Teleport to="body">
      <!-- Above Nuxt UI's modal (z-50): this same box is used by the map inside
           the proposal picker, which is itself a dialog.

           Deliberately NOT a scroll container. `max-h-* overflow-y-auto` makes
           Chrome give this its own composited scrolling layer, and above
           MapLibre's WebGL canvas that layer was being painted as a stray black
           rectangle — appearing exactly as the first results arrived, which is
           when the list first overflowed. The API caps results at GEOCODER_LIMIT,
           so the list is short enough to render at its natural height. -->
      <div
        v-if="open"
        ref="menu"
        :style="menuStyle"
        class="z-[60] rounded-md bg-white shadow-lg ring-1 ring-gray-200 dark:bg-gray-900 dark:ring-gray-700"
      >
        <p v-if="loading && results.length === 0" class="px-3 py-2 text-sm text-gray-500">
          Searching…
        </p>
        <!-- "Search is down" and "that place does not exist" look identical if
             you collapse them into one empty state, and the fix differs. -->
        <p v-else-if="failed" class="px-3 py-2 text-sm text-gray-500">
          Search is unavailable right now. You can still click the map.
        </p>
        <p v-else-if="results.length === 0" class="px-3 py-2 text-sm text-gray-500">
          No places found for “{{ query.trim() }}”.
        </p>

        <ul v-else class="divide-y divide-gray-100 dark:divide-gray-800">
          <li v-for="(place, i) in results" :key="place.id">
            <button
              type="button"
              class="w-full text-left px-3 py-2 transition-colors hover:bg-gray-50 dark:hover:bg-gray-800"
              :class="i === activeIndex ? 'bg-gray-50 dark:bg-gray-800' : ''"
              @mouseenter="activeIndex = i"
              @click="choose(place)"
            >
              <span class="block text-sm truncate">{{ place.name }}</span>
              <!-- Empty for a country, whose name is already its own context. -->
              <span v-if="place.context" class="block text-xs text-gray-500 truncate">
                {{ place.context }}
              </span>
            </button>
          </li>
        </ul>

        <p v-if="results.length" class="px-3 py-1.5 text-[10px] text-gray-400 border-t border-gray-100 dark:border-gray-800">
          Results © OpenStreetMap contributors
        </p>
      </div>
    </Teleport>
  </div>
</template>
