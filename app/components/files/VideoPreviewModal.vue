<script setup lang="ts">
import type { FileItem } from "~/composables/files.types";

const props = withDefaults(
  defineProps<{
    open: boolean;
    file: FileItem | null;
    videoUrlFetcher: (id: string) => Promise<string>;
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

const activeFile = ref<FileItem | null>(null);
const videoUrl = ref<string | null>(null);
const loading = ref(false);

async function fetchUrl(file: FileItem) {
  loading.value = true;
  videoUrl.value = null;
  try {
    videoUrl.value = await props.videoUrlFetcher(file.id);
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && props.file) {
      activeFile.value = props.file;
      fetchUrl(props.file);
    } else {
      activeFile.value = null;
      videoUrl.value = null;
      renaming.value = false;
    }
  },
);

// Keep activeFile in sync when the underlying file object is replaced in the
// list (e.g. after a rename the composable swaps in updated metadata).
watch(
  () => props.file,
  (file) => {
    if (props.open && file && file.id === activeFile.value?.id) {
      activeFile.value = file;
    }
  },
);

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
        class="relative h-full min-h-[60vh] flex items-center justify-center"
        @click="emit('update:open', false)"
      >
        <div
          v-if="loading"
          class="flex flex-col items-center gap-3 text-gray-400"
          @click.stop
        >
          <UIcon name="i-lucide-loader-circle" class="animate-spin w-8 h-8" />
          <span class="text-sm">Loading video…</span>
        </div>
        <video
          v-else-if="videoUrl"
          :src="videoUrl"
          controls
          autoplay
          class="max-w-full max-h-[80vh] rounded bg-black"
          @click.stop
        />
      </div>
    </template>
  </UModal>
</template>
