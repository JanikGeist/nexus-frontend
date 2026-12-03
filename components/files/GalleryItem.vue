<script setup lang="ts">
import type { FileItem } from "~/composables/files.types";
import { useLazyThumbnail } from "~/composables/useLazyThumbnail";

const props = defineProps<{
  file: FileItem;
  deleting: boolean;
  readonly: boolean;
  thumbnailUrlFetcher: (id: string, size?: number) => Promise<string>;
  canRename?: boolean;
  canMove?: boolean;
  canDelete?: boolean;
  showShare?: boolean;
}>();

const emit = defineEmits<{
  preview: [];
  download: [];
  delete: [];
  rename: [newName: string];
  move: [];
  share: [];
}>();

// ── Permissions ────────────────────────────────────────────────────────────

const resolvedCanRename = computed(() => props.canRename ?? !props.readonly);
const resolvedCanMove = computed(() => props.canMove ?? !props.readonly);
const resolvedCanDelete = computed(() => props.canDelete ?? !props.readonly);
const resolvedShowShare = computed(() => props.showShare ?? !props.readonly);

// ── Thumbnail ──────────────────────────────────────────────────────────────

const fileId = computed(() => props.file.id);
const isVideo = computed(() => props.file.contentType.startsWith("video/"));
// The gallery only lists media (images + videos), all of which have thumbnails.
const hasThumbnail = computed(() => true);
const {
  el: itemEl,
  thumbnailUrl,
  loading: thumbLoading,
} = useLazyThumbnail(fileId, hasThumbnail, props.thumbnailUrlFetcher);

// ── Rename ─────────────────────────────────────────────────────────────────

const fileExtension = computed(() => {
  const name = props.file.filename;
  const dotIdx = name.lastIndexOf(".");
  return dotIdx > 0 ? name.slice(dotIdx) : "";
});

const renameBaseName = computed(() => {
  const ext = fileExtension.value;
  return ext ? props.file.filename.slice(0, -ext.length) : props.file.filename;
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
  const trimmed = renameValue.value.trim();
  if (!trimmed) {
    cancelRename();
    return;
  }
  const newName = trimmed + fileExtension.value;
  if (newName !== props.file.filename) {
    emit("rename", newName);
  }
  renaming.value = false;
}

function cancelRename() {
  renaming.value = false;
}

// ── Dropdown actions ───────────────────────────────────────────────────────

const dropdownItems = computed(() => {
  const items: Array<{ label: string; icon: string; onSelect: () => void }> =
    [];

  items.push({
    label: "Download",
    icon: "i-lucide-download",
    onSelect: () => emit("download"),
  });
  if (resolvedCanMove.value) {
    items.push({
      label: "Move to",
      icon: "i-lucide-folder-input",
      onSelect: () => emit("move"),
    });
  }
  if (resolvedCanRename.value) {
    items.push({
      label: "Rename",
      icon: "i-lucide-pencil",
      onSelect: startRename,
    });
  }
  if (resolvedShowShare.value) {
    items.push({
      label: "Share",
      icon: "i-lucide-share-2",
      onSelect: () => emit("share"),
    });
  }
  if (resolvedCanDelete.value) {
    items.push({
      label: "Delete",
      icon: "i-lucide-trash-2",
      onSelect: () => emit("delete"),
    });
  }
  return [items];
});

const hasDropdownActions = computed(() => dropdownItems.value[0]!.length > 0);
</script>

<template>
  <li
    ref="itemEl"
    class="relative aspect-square overflow-hidden rounded-lg group cursor-pointer bg-gray-100 dark:bg-gray-800"
  >
    <!-- Thumbnail -->
    <img
      v-if="thumbnailUrl"
      :src="thumbnailUrl"
      :alt="file.filename"
      class="w-full h-full object-cover"
      @error="thumbnailUrl = null"
    />
    <!-- Loading pulse -->
    <div
      v-else-if="thumbLoading"
      class="w-full h-full animate-pulse bg-gray-200 dark:bg-gray-700"
    />
    <!-- Fallback icon for when thumbnail unavailable -->
    <div v-else class="w-full h-full flex items-center justify-center">
      <UIcon
        :name="isVideo ? 'i-lucide-film' : 'i-lucide-image'"
        class="w-10 h-10 text-gray-300 dark:text-gray-600"
      />
    </div>

    <!-- Play badge for videos -->
    <div
      v-if="isVideo"
      class="absolute inset-0 flex items-center justify-center pointer-events-none"
    >
      <div class="rounded-full bg-black/50 p-2">
        <UIcon name="i-lucide-play" class="w-6 h-6 text-white" />
      </div>
    </div>

    <!-- Hover overlay -->
    <div
      class="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-2 gap-1"
      @click.stop="!renaming && emit('preview')"
    >
      <!-- Inline rename input -->
      <div v-if="renaming" class="flex items-center w-full" @click.stop>
        <input
          ref="renameInput"
          v-model="renameValue"
          class="flex-1 min-w-0 text-sm border border-primary-500 rounded-l px-1 py-0.5 bg-white dark:bg-gray-900 outline-none text-gray-900 dark:text-gray-100"
          @keydown.enter="submitRename"
          @keydown.escape="cancelRename"
          @blur="submitRename"
        />
        <span
          v-if="fileExtension"
          class="text-sm text-gray-400 bg-gray-100 dark:bg-gray-800 border border-l-0 border-primary-500 rounded-r px-1 py-0.5 flex-shrink-0"
          >{{ fileExtension }}</span
        >
      </div>

      <!-- Bottom row: filename + actions -->
      <template v-else>
        <div class="flex items-end justify-between gap-1">
          <span
            class="text-xs text-white font-medium truncate leading-tight"
            :title="file.filename"
          >
            {{ file.filename }}
          </span>
          <UDropdownMenu v-if="hasDropdownActions" :items="dropdownItems">
            <UButton
              size="xs"
              variant="ghost"
              icon="i-lucide-more-horizontal"
              class="flex-shrink-0 text-white hover:bg-white/20"
              :loading="deleting"
              @click.stop
            />
          </UDropdownMenu>
        </div>
      </template>
    </div>
  </li>
</template>
