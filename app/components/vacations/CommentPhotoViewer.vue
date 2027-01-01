<script setup lang="ts">
import type { CommentAttachment } from "~/composables/useVacations";

/**
 * Full-view for a comment photo, opened by tapping a thumbnail in the thread.
 *
 * Deliberately not files/ImagePreviewModal: that one is built around a
 * FileItem and the actions an owner has over it (rename, move, share, delete).
 * A comment attachment is none of those things — the viewer usually does not
 * own the file and can only look at it — so the two have nothing to share
 * beyond the fullscreen UModal they both sit in.
 *
 * `photos` is the whole comment's set rather than a single image, so a
 * four-photo comment can be paged through without closing and reopening.
 */
const props = defineProps<{
  open: boolean;
  photos: CommentAttachment[];
  /** Which of `photos` to show first. */
  startIndex: number;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
}>();

const index = ref(0);

// Only re-seed on open. Following props.startIndex while open would yank the
// image back to the tapped one the moment the user pages away from it.
watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) index.value = props.startIndex;
  },
);

const current = computed<CommentAttachment | null>(
  () => props.photos[index.value] ?? null,
);
const hasPrev = computed(() => index.value > 0);
const hasNext = computed(() => index.value < props.photos.length - 1);

function prev() {
  if (hasPrev.value) index.value--;
}

function next() {
  if (hasNext.value) index.value++;
}

function close() {
  emit("update:open", false);
}

// Escape is handled by UModal itself; only the arrows need wiring.
function onKeydown(event: KeyboardEvent) {
  if (!props.open) return;
  if (event.key === "ArrowLeft") prev();
  if (event.key === "ArrowRight") next();
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));

// ── Touch / swipe navigation ────────────────────────────────────────────────

let touchStartX = 0;

function onTouchStart(event: TouchEvent) {
  touchStartX = event.touches[0]!.clientX;
}

function onTouchEnd(event: TouchEvent) {
  const delta = touchStartX - event.changedTouches[0]!.clientX;
  if (Math.abs(delta) < 50) return;
  if (delta > 0) next();
  else prev();
}
</script>

<template>
  <UModal :open="open" fullscreen @update:open="emit('update:open', $event)">
    <template #header>
      <div class="flex items-center justify-between gap-2 w-full">
        <span class="font-semibold text-sm truncate">{{
          current?.filename ?? ""
        }}</span>
        <div class="flex items-center gap-2 flex-shrink-0">
          <span v-if="photos.length > 1" class="text-xs text-gray-400">
            {{ index + 1 }} / {{ photos.length }}
          </span>
          <UButton
            variant="ghost"
            icon="i-lucide-x"
            size="sm"
            aria-label="Close photo"
            @click="close"
          />
        </div>
      </div>
    </template>

    <template #body>
      <!-- Clicking the backdrop closes; the image itself stops the event so a
           tap on the photo is not read as a tap outside it. -->
      <div
        class="relative h-full min-h-[60vh] select-none cursor-pointer"
        @click="close"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
      >
        <div class="flex items-center justify-center h-full min-h-[60vh]">
          <img
            v-if="current"
            :src="current.url"
            :alt="current.filename"
            class="max-w-full max-h-[75vh] object-contain rounded cursor-default"
            @click.stop
          />
        </div>

        <UButton
          v-if="hasPrev"
          variant="solid"
          color="neutral"
          icon="i-lucide-chevron-left"
          size="xl"
          aria-label="Previous photo"
          class="absolute left-3 top-1/2 -translate-y-1/2 opacity-80 hover:opacity-100"
          @click.stop="prev"
        />
        <UButton
          v-if="hasNext"
          variant="solid"
          color="neutral"
          icon="i-lucide-chevron-right"
          size="xl"
          aria-label="Next photo"
          class="absolute right-3 top-1/2 -translate-y-1/2 opacity-80 hover:opacity-100"
          @click.stop="next"
        />
      </div>
    </template>
  </UModal>
</template>
