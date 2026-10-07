<script setup lang="ts">
import type { FileItem } from "~/composables/files.types";

const props = withDefaults(
  defineProps<{
    open: boolean;
    file: FileItem | null;
    downloadUrlFetcher: (id: string) => Promise<string>;
    /** Full list of images for prev/next navigation. Only used in gallery context. */
    files?: FileItem[];
    canRename?: boolean;
    canMove?: boolean;
    canDelete?: boolean;
    showShare?: boolean;
  }>(),
  {
    canRename: true,
    canMove: true,
    canDelete: true,
    showShare: true,
  },
);

const emit = defineEmits<{
  "update:open": [value: boolean];
  download: [file: FileItem];
  rename: [file: FileItem, newName: string];
  move: [file: FileItem];
  share: [file: FileItem];
  delete: [file: FileItem];
}>();

// ── Active file (may differ from props.file when navigating) ────────────────

const activeFile = ref<FileItem | null>(null);
const imageUrl = ref<string | null>(null);
const loading = ref(false);

async function fetchUrl(file: FileItem) {
  loading.value = true;
  imageUrl.value = null;
  try {
    imageUrl.value = await props.downloadUrlFetcher(file.id);
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && props.file) {
      activeFile.value = props.file;
    } else {
      activeFile.value = null;
      imageUrl.value = null;
      renaming.value = false;
    }
  },
);

watch(activeFile, (file, prev) => {
  renaming.value = false;
  // Only fetch a new URL when the file ID changes (navigation), not when the
  // same file's metadata is refreshed after e.g. a rename.
  if (props.open && file && file.id !== prev?.id) {
    fetchUrl(file);
  }
});

// Keep activeFile in sync when the underlying file object is replaced in the list
// (e.g. after a rename the composable swaps the object with updated metadata)
watch(
  () => props.files?.find((f) => f.id === activeFile.value?.id),
  (updated) => {
    if (updated && updated !== activeFile.value) {
      activeFile.value = updated;
    }
  },
);

// ── Navigation ──────────────────────────────────────────────────────────────

const activeIndex = computed(() => {
  if (!props.files || !activeFile.value) return -1;
  return props.files.findIndex((f) => f.id === activeFile.value!.id);
});

const hasPrev = computed(() => activeIndex.value > 0);
const hasNext = computed(
  () => !!props.files && activeIndex.value < props.files.length - 1,
);

function prev() {
  if (!hasPrev.value || !props.files) return;
  activeFile.value = props.files[activeIndex.value - 1]!;
}

function next() {
  if (!hasNext.value || !props.files) return;
  activeFile.value = props.files[activeIndex.value + 1]!;
}

// ── Touch / swipe navigation ────────────────────────────────────────────────

let touchStartX = 0;

function onTouchStart(e: TouchEvent) {
  touchStartX = e.touches[0]!.clientX;
}

function onTouchEnd(e: TouchEvent) {
  const delta = touchStartX - e.changedTouches[0]!.clientX;
  if (Math.abs(delta) < 50) return;
  if (delta > 0) next();
  else prev();
}

// ── Keyboard navigation ─────────────────────────────────────────────────────

function onKeydown(e: KeyboardEvent) {
  if (!props.open) return;
  if (renaming.value) return;
  if (e.key === "ArrowLeft") prev();
  if (e.key === "ArrowRight") next();
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));

// ── Inline rename ───────────────────────────────────────────────────────────

const fileExtension = computed(() => {
  if (!activeFile.value) return "";
  const name = activeFile.value.filename;
  const dotIdx = name.lastIndexOf(".");
  return dotIdx > 0 ? name.slice(dotIdx) : "";
});

const renameBaseName = computed(() => {
  if (!activeFile.value) return "";
  const ext = fileExtension.value;
  return ext
    ? activeFile.value.filename.slice(0, -ext.length)
    : activeFile.value.filename;
});

const renaming = ref(false);
const renameValue = ref("");
const renameInput = ref<HTMLInputElement | null>(null);

function startRename() {
  renameValue.value = renameBaseName.value;
  renaming.value = true;
  nextTick(() => renameInput.value?.select());
}

function submitRename() {
  if (!activeFile.value) {
    cancelRename();
    return;
  }
  const trimmed = renameValue.value.trim();
  if (!trimmed) {
    cancelRename();
    return;
  }
  const newName = trimmed + fileExtension.value;
  if (newName !== activeFile.value.filename) {
    emit("rename", activeFile.value, newName);
  }
  renaming.value = false;
}

function cancelRename() {
  renaming.value = false;
}

// ── Dropdown actions ────────────────────────────────────────────────────────

const dropdownItems = computed(() => {
  if (!activeFile.value) return [[]];
  const file = activeFile.value;
  const items: Array<{ label: string; icon: string; onSelect: () => void }> =
    [];

  items.push({
    label: "Download",
    icon: "i-lucide-download",
    onSelect: () => emit("download", file),
  });
  if (props.canMove) {
    items.push({
      label: "Move to",
      icon: "i-lucide-folder-input",
      onSelect: () => emit("move", file),
    });
  }
  if (props.canRename) {
    items.push({
      label: "Rename",
      icon: "i-lucide-pencil",
      onSelect: startRename,
    });
  }
  if (props.showShare) {
    items.push({
      label: "Share",
      icon: "i-lucide-share-2",
      onSelect: () => emit("share", file),
    });
  }
  if (props.canDelete) {
    items.push({
      label: "Delete",
      icon: "i-lucide-trash-2",
      onSelect: () => emit("delete", file),
    });
  }
  return [items];
});
</script>

<template>
  <UModal :open="open" fullscreen @update:open="emit('update:open', $event)">
    <template #header>
      <div class="flex items-center justify-between gap-2 w-full">
        <!-- Rename mode: input replaces the filename -->
        <div v-if="renaming" class="flex items-center gap-2 flex-1 min-w-0">
          <div class="flex items-center flex-1 min-w-0">
            <input
              ref="renameInput"
              v-model="renameValue"
              class="flex-1 min-w-0 text-sm border border-primary-500 rounded-l px-2 py-1 bg-white dark:bg-gray-900 outline-none"
              @keydown.enter="submitRename"
              @keydown.escape="cancelRename"
            />
            <span
              v-if="fileExtension"
              class="text-sm text-gray-400 bg-gray-100 dark:bg-gray-800 border border-l-0 border-primary-500 rounded-r px-2 py-1 flex-shrink-0"
              >{{ fileExtension }}</span
            >
          </div>
          <UButton size="sm" @click="submitRename">Save</UButton>
          <UButton size="sm" variant="ghost" @click="cancelRename"
            >Cancel</UButton
          >
        </div>

        <!-- Normal mode: filename + actions menu -->
        <div v-else class="flex items-center gap-2 min-w-0">
          <span class="font-semibold text-sm truncate">{{
            activeFile?.filename ?? ""
          }}</span>
          <UDropdownMenu
            v-if="activeFile && dropdownItems[0]!.length"
            :items="dropdownItems"
          >
            <UButton
              variant="ghost"
              icon="i-lucide-more-horizontal"
              size="sm"
            />
          </UDropdownMenu>
        </div>

        <!-- Close button — always on the right -->
        <UButton
          variant="ghost"
          icon="i-lucide-x"
          size="sm"
          class="flex-shrink-0"
          @click="emit('update:open', false)"
        />
      </div>
    </template>

    <template #body>
      <div
        class="relative h-full min-h-[60vh] select-none cursor-pointer"
        @click="emit('update:open', false)"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
      >
        <!-- Image area -->
        <div class="flex items-center justify-center h-full min-h-[60vh]">
          <div
            v-if="loading"
            class="flex flex-col items-center gap-3 text-gray-400"
            @click.stop
          >
            <UIcon name="i-lucide-loader-circle" class="animate-spin w-8 h-8" />
            <span class="text-sm">Loading preview…</span>
          </div>
          <img
            v-else-if="imageUrl"
            :src="imageUrl"
            :alt="activeFile?.filename"
            class="max-w-full max-h-[75vh] object-contain rounded cursor-default"
            @click.stop
          />
        </div>

        <!-- Arrows -->
        <UButton
          v-if="hasPrev"
          variant="solid"
          color="neutral"
          icon="i-lucide-chevron-left"
          size="xl"
          class="absolute left-3 top-1/2 -translate-y-1/2 opacity-80 hover:opacity-100"
          @click.stop="prev"
        />
        <UButton
          v-if="hasNext"
          variant="solid"
          color="neutral"
          icon="i-lucide-chevron-right"
          size="xl"
          class="absolute right-3 top-1/2 -translate-y-1/2 opacity-80 hover:opacity-100"
          @click.stop="next"
        />
      </div>
    </template>
  </UModal>
</template>
