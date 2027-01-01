<script setup lang="ts">
import type { PlaceResult } from "~/composables/useVacations";
import { useVacations } from "~/composables/useVacations";

const emit = defineEmits<{
  pick: [place: PlaceResult];
}>();

const { searchPlaces } = useVacations();

const query = ref("");
const results = ref<PlaceResult[]>([]);
const open = ref(false);
const loading = ref(false);
/** Set when the geocoder itself is unreachable (503) — deliberately distinct
 *  from "no matches", since the two need different reactions from the user. */
const failed = ref(false);
const activeIndex = ref(-1);

const root = ref<HTMLDivElement | null>(null);

/** Matches the server-side @MinLength(2) on the query, so we never fire a
 *  request the API would reject anyway. */
const MIN_QUERY = 2;

/** How many results a phone shows; wider screens show all of them. */
const MOBILE_ROWS = 4;

// Debounce + abort, the same shape as the user search in pages/admin/
// notifications.vue — it is the only remote type-ahead in the app. Without the
// abort, a slow early keystroke can land after a fast later one and overwrite
// the newer results.
let timer: ReturnType<typeof setTimeout> | null = null;
let abort: AbortController | null = null;

watch(query, (q) => {
  if (timer) clearTimeout(timer);
  abort?.abort();
  failed.value = false;

  if (q.trim().length < MIN_QUERY) {
    results.value = [];
    loading.value = false;
    open.value = false;
    return;
  }

  open.value = true;
  loading.value = true;
  timer = setTimeout(async () => {
    abort = new AbortController();
    try {
      results.value = await searchPlaces(q.trim(), abort.signal);
      activeIndex.value = results.value.length > 0 ? 0 : -1;
    } catch (err: unknown) {
      // An aborted request is the expected path on every keystroke, not a
      // failure — leave the previous results and the error flag alone.
      if ((err as { name?: string })?.name === "AbortError") return;
      results.value = [];
      failed.value = true;
    } finally {
      if (!abort?.signal.aborted) loading.value = false;
    }
  }, 300);
});

/**
 * A country's context is empty — its name is already its own context — which
 * rendered a bare row with no second line. Next to "Germany / Houston, Texas,
 * United States" that is far too easy to mistake for the other one, so fall
 * back to naming what kind of place it is.
 */
function subtitle(place: PlaceResult): string {
  if (place.context) return place.context;
  if (!place.kind) return "";
  return place.kind.charAt(0).toUpperCase() + place.kind.slice(1);
}

function choose(place: PlaceResult) {
  emit("pick", place);
  // Keep the text so the box reads as "showing results for X", but drop the
  // dropdown — the map has moved and it would only cover it.
  close();
}

function close() {
  open.value = false;
  activeIndex.value = -1;
}

// mousemove, not mouseenter: the dropdown opens directly under the cursor, and
// mouseenter fires for a row that merely appears beneath a stationary pointer.
// That silently moved the highlighted row, so Enter confirmed a place the user
// never chose — picking "Germany, Houston, Texas" instead of the country.
function move(delta: number) {
  if (!open.value || results.value.length === 0) return;
  const next = activeIndex.value + delta;
  activeIndex.value = (next + results.value.length) % results.value.length;
}

function onEnter() {
  const place = results.value[activeIndex.value];
  if (place) choose(place);
}

/** Re-opening on focus lets you get back to results you dismissed without
 *  retyping the query. */
function onFocus() {
  if (results.value.length > 0 || failed.value) open.value = true;
}

function clear() {
  query.value = "";
  results.value = [];
  close();
}

// Clicking the map (or anywhere else) dismisses the dropdown. Registered on the
// document because the map canvas is a sibling, not a child, of this component.
function onDocumentPointerDown(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) close();
}

onMounted(() =>
  document.addEventListener("pointerdown", onDocumentPointerDown),
);

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocumentPointerDown);
  if (timer) clearTimeout(timer);
  abort?.abort();
});
</script>

<template>
  <div ref="root" class="relative w-full sm:w-72">
    <UInput
      v-model="query"
      placeholder="Search for a place…"
      icon="i-lucide-search"
      size="sm"
      class="w-full"
      :ui="{
        base: 'bg-white/95 dark:bg-gray-900/95 shadow h-10 sm:h-8 text-base sm:text-sm',
      }"
      @focus="onFocus"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="onEnter"
      @keydown.esc.stop.prevent="query ? clear() : close()"
    >
      <template #trailing>
        <UIcon
          v-if="loading"
          name="i-lucide-loader-circle"
          class="w-4 h-4 animate-spin text-gray-400"
        />
        <button
          v-else-if="query"
          type="button"
          class="p-1.5 -m-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
          aria-label="Clear search"
          @click="clear"
        >
          <UIcon name="i-lucide-x" class="w-5 h-5 sm:w-4 sm:h-4" />
        </button>
      </template>
    </UInput>

    <!-- Plain absolutely-positioned child, NOT teleported. A teleport to
         <body> is unclickable inside the proposal picker: Reka UI sets
         pointer-events: none on <body> while a dialog is open and re-enables
         it only within the dialog, so clicks fell through to the map beneath
         — which in pick mode drops a pin.

         Deliberately NOT a scroll container. `max-h-* overflow-y-auto` makes
         Chrome give this its own composited layer, and above MapLibre's WebGL
         canvas that layer was painted as a stray black rectangle, appearing
         exactly as the first results arrived — which is when the list first
         overflowed. The API caps results at GEOCODER_LIMIT, so the list is
         short enough to render at its natural height and to fit inside the
         modal body without being clipped. -->
    <div
      v-if="open"
      class="absolute z-20 mt-1 w-full rounded-md bg-white shadow-lg ring-1 ring-gray-200 dark:bg-gray-900 dark:ring-gray-700"
    >
      <p
        v-if="loading && results.length === 0"
        class="px-3 py-2 text-sm text-gray-500"
      >
        Searching…
      </p>
      <!-- "Search is down" and "that place does not exist" look identical if
           you collapse them into one empty state, and the fix differs. -->
      <p v-else-if="failed" class="px-3 py-2 text-sm text-gray-500">
        Search is unavailable right now. You can still click the map.
      </p>
      <p
        v-else-if="results.length === 0"
        class="px-3 py-2 text-sm text-gray-500"
      >
        No places found for “{{ query.trim() }}”.
      </p>

      <ul v-else class="divide-y divide-gray-100 dark:divide-gray-800">
        <!-- The dropdown cannot scroll (that layer is what painted a black box
             over the canvas), so on a phone it has to be short enough to fit a
             55vh map, and shorter still than the 360px map in the picker.
             Trimming rows beats overflowing the map or the modal body. -->
        <li
          v-for="(place, i) in results"
          :key="place.id"
          :class="i >= MOBILE_ROWS ? 'hidden sm:list-item' : ''"
        >
          <button
            type="button"
            class="w-full text-left px-3 py-3 sm:py-2 transition-colors hover:bg-gray-50 dark:hover:bg-gray-800"
            :class="
              i === activeIndex ? 'bg-primary-50 dark:bg-primary-900/30' : ''
            "
            @mousemove="activeIndex = i"
            @click="choose(place)"
          >
            <span class="block text-sm truncate">{{ place.name }}</span>
            <span class="block text-xs text-gray-500 truncate">
              {{ subtitle(place) }}
            </span>
          </button>
        </li>
      </ul>

      <p
        v-if="results.length"
        class="px-3 py-1.5 text-[10px] text-gray-400 border-t border-gray-100 dark:border-gray-800"
      >
        Results © OpenStreetMap contributors
      </p>
    </div>
  </div>
</template>
