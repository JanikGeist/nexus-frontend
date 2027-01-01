<script setup lang="ts">
import type { Folder, FileItem } from "~/composables/files.types";
import { useLazyThumbnail } from "~/composables/useLazyThumbnail";
import { formatBytes, formatDate } from "~/composables/useFileBrowser";

const props = defineProps<{
  item: Folder | FileItem;
  type: "folder" | "file";
  view: "list" | "grid";
  deleting: boolean;
  readonly: boolean;
  skeleton: boolean;
  canMoveUp: boolean;
  selected: boolean;
  thumbnailUrlFetcher: (id: string, size?: number) => Promise<string>;
  /** Fine-grained permission overrides — each defaults to !readonly when omitted */
  canRename?: boolean;
  canMove?: boolean;
  canDelete?: boolean;
  showShare?: boolean;
  /** Whether folders offer "Download as zip" (off for shared browsers). Defaults to on. */
  canDownloadFolder?: boolean;
}>();

const emit = defineEmits<{
  enter: [];
  delete: [];
  download: [];
  rename: [newName: string];
  move: [];
  moveUp: [];
  share: [];
  toggleSelect: [id: string];
  select: [];
  preview: [];
  dropMove: [sourceId: string, sourceType: "file" | "folder"];
}>();

// ── Helpers ──────────────────────────────────────────────────────────────────

const isFolder = computed(() => props.type === "folder");
const asFolder = computed(() => props.item as Folder);
const asFile = computed(() => props.item as FileItem);

const isImage = computed(
  () => props.type === "file" && asFile.value.contentType.startsWith("image/"),
);

const isVideo = computed(
  () => props.type === "file" && asFile.value.contentType.startsWith("video/"),
);

// Images and videos both have a server-side thumbnail and an in-app preview.
const hasThumbnail = computed(() => isImage.value || isVideo.value);

const displayName = computed(() =>
  isFolder.value ? asFolder.value.name : asFile.value.filename,
);

const fileSize = computed(() =>
  props.type === "file" ? formatBytes(asFile.value.sizeBytes) : null,
);

const fileDate = computed(() => formatDate(props.item.createdAt));

function mimeIcon(contentType: string): string {
  if (contentType.startsWith("video/")) return "i-lucide-film";
  if (contentType.startsWith("audio/")) return "i-lucide-music";
  if (contentType === "application/pdf") return "i-lucide-file-text";
  if (
    contentType.includes("zip") ||
    contentType.includes("tar") ||
    contentType.includes("gzip") ||
    contentType.includes("x-7z") ||
    contentType.includes("x-rar")
  )
    return "i-lucide-archive";
  if (
    contentType.includes("spreadsheet") ||
    contentType === "text/csv" ||
    contentType.includes("excel")
  )
    return "i-lucide-table";
  if (
    contentType.includes("word") ||
    contentType === "application/rtf" ||
    contentType.includes("opendocument.text")
  )
    return "i-lucide-file-type";
  if (contentType.startsWith("text/")) return "i-lucide-file-code";
  return "i-lucide-file";
}

const iconName = computed(() => {
  if (isFolder.value) return "i-lucide-folder";
  return mimeIcon(asFile.value.contentType);
});

const iconClass = computed(() => {
  if (isFolder.value) return "text-yellow-400";
  return "text-gray-400";
});

// ── Thumbnail ─────────────────────────────────────────────────────────────────

const fileId = computed(() => props.item.id);
const {
  el: itemEl,
  thumbnailUrl,
  loading: thumbLoading,
} = useLazyThumbnail(
  fileId,
  hasThumbnail,
  props.thumbnailUrlFetcher,
  // 32 px (list) or 64 px (grid) icons, at twice the density.
  () => (props.view === "list" ? 64 : 128),
);

// ── Rename ────────────────────────────────────────────────────────────────────

// For files: split into base name + extension so the extension cannot be changed
const fileExtension = computed(() => {
  if (props.type !== "file") return "";
  const name = asFile.value.filename;
  const dotIdx = name.lastIndexOf(".");
  return dotIdx > 0 ? name.slice(dotIdx) : "";
});

const renameBaseName = computed(() => {
  if (props.type !== "file") return displayName.value;
  const ext = fileExtension.value;
  return ext
    ? asFile.value.filename.slice(0, -ext.length)
    : asFile.value.filename;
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
  const newName =
    props.type === "file" ? trimmed + fileExtension.value : trimmed;
  if (newName !== displayName.value) {
    emit("rename", newName);
  }
  renaming.value = false;
}

function cancelRename() {
  renaming.value = false;
}

// ── Resolved permissions ───────────────────────────────────────────────────

const resolvedCanRename = computed(() => props.canRename ?? !props.readonly);
const resolvedCanMove = computed(() => props.canMove ?? !props.readonly);
const resolvedCanDelete = computed(() => props.canDelete ?? !props.readonly);
const resolvedShowShare = computed(() => props.showShare ?? !props.readonly);
// Folder zip download is available everywhere except where explicitly disabled (shared browsers).
const resolvedCanDownloadFolder = computed(
  () => props.canDownloadFolder !== false,
);

// ── Dropdown actions (grid view) ──────────────────────────────────────────────

const dropdownItems = computed(() => {
  const items: Array<{ label: string; icon: string; onSelect: () => void }> =
    [];

  if (!isFolder.value) {
    items.push({
      label: "Download",
      icon: "i-lucide-download",
      onSelect: () => emit("download"),
    });
  } else if (resolvedCanDownloadFolder.value) {
    items.push({
      label: "Download as zip",
      icon: "i-lucide-folder-down",
      onSelect: () => emit("download"),
    });
  }
  if (resolvedCanMove.value && props.canMoveUp) {
    items.push({
      label: "Move to parent",
      icon: "i-lucide-folder-up",
      onSelect: () => emit("moveUp"),
    });
  }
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

// ── Drag & drop ───────────────────────────────────────────────────────────────

function onDragStart(e: DragEvent) {
  e.dataTransfer?.setData(
    "application/x-nexus-item",
    JSON.stringify({ id: props.item.id, type: props.type }),
  );
  if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
}

// Counter-based hover tracking for folder drop targets (same pattern as FileBrowser)
const dragEnterCount = ref(0);
const isDragTarget = computed(() => isFolder.value && dragEnterCount.value > 0);

function onFolderDragEnter(e: DragEvent) {
  if (
    !isFolder.value ||
    !e.dataTransfer?.types.includes("application/x-nexus-item")
  )
    return;
  e.preventDefault();
  dragEnterCount.value++;
}

function onFolderDragLeave() {
  if (!isFolder.value) return;
  dragEnterCount.value = Math.max(0, dragEnterCount.value - 1);
}

function onFolderDragOver(e: DragEvent) {
  if (
    !isFolder.value ||
    !e.dataTransfer?.types.includes("application/x-nexus-item")
  )
    return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
}

function onFolderDrop(e: DragEvent) {
  if (!isFolder.value) return;
  e.preventDefault();
  e.stopPropagation();
  dragEnterCount.value = 0;
  const raw = e.dataTransfer?.getData("application/x-nexus-item");
  if (!raw) return;
  const { id, type } = JSON.parse(raw) as {
    id: string;
    type: "file" | "folder";
  };
  if (id === props.item.id) return; // can't drop onto itself
  emit("dropMove", id, type);
}

// ── Click handler ─────────────────────────────────────────────────────────────

function handleClick() {
  if (isFolder.value) {
    emit("enter");
  } else {
    emit("toggleSelect", props.item.id);
  }
}

// Clicking a media thumbnail opens the preview/player instead of selecting.
function handleThumbnailClick(e: MouseEvent) {
  if (!hasThumbnail.value) return;
  e.stopPropagation();
  emit("preview");
}
</script>

<template>
  <!-- Skeleton state -->
  <li
    v-if="skeleton"
    :class="
      view === 'list'
        ? 'flex items-center gap-3 py-2.5 px-1'
        : 'flex flex-col items-center gap-2 p-3 rounded-lg border border-gray-100 dark:border-gray-800'
    "
  >
    <div
      class="w-5 h-5 rounded bg-gray-200 dark:bg-gray-700 animate-pulse flex-shrink-0"
    />
    <div
      :class="
        view === 'list'
          ? 'flex-1 h-4 rounded bg-gray-200 dark:bg-gray-700 animate-pulse'
          : 'w-full h-3 rounded bg-gray-200 dark:bg-gray-700 animate-pulse'
      "
    />
  </li>

  <!-- Real item -->
  <li
    v-else
    ref="itemEl"
    draggable="true"
    class="cursor-pointer"
    :class="[
      view === 'list'
        ? 'flex items-center gap-3 py-2.5 px-1 group rounded transition-colors'
        : 'relative flex flex-col items-center gap-2 p-3 rounded-lg border transition-colors group',
      view === 'list' && !selected
        ? 'hover:bg-gray-50 dark:hover:bg-gray-900'
        : '',
      view === 'grid' && !selected
        ? 'border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900 hover:border-gray-200 dark:hover:border-gray-700'
        : '',
      selected
        ? 'bg-primary-50/60 dark:bg-primary-900/25 border-primary-300 dark:border-primary-700'
        : '',
      isDragTarget
        ? 'ring-2 ring-primary-500 bg-primary-50/50 dark:bg-primary-900/20'
        : '',
    ]"
    @click="handleClick"
    @dragstart="onDragStart"
    @dragenter="onFolderDragEnter"
    @dragleave="onFolderDragLeave"
    @dragover="onFolderDragOver"
    @drop="onFolderDrop"
  >
    <!-- Checkbox — grid view (absolute overlay top-left) -->
    <div
      v-if="view === 'grid'"
      class="absolute top-1.5 left-1.5 z-10 transition-opacity"
      :class="selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'"
      @click.stop="emit('toggleSelect', item.id)"
    >
      <input
        type="checkbox"
        :checked="selected"
        class="w-4 h-4 cursor-pointer accent-primary-500"
        @change.stop
      />
    </div>
    <!-- Checkbox — list view -->
    <div
      v-if="view === 'list'"
      class="flex-shrink-0 flex items-center transition-opacity"
      :class="selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'"
      @click.stop="emit('toggleSelect', item.id)"
    >
      <input
        type="checkbox"
        :checked="selected"
        class="w-4 h-4 cursor-pointer accent-primary-500"
        @change.stop
      />
    </div>

    <!-- Icon / Thumbnail -->
    <div
      :class="[
        view === 'list'
          ? 'w-8 h-8 flex-shrink-0 flex items-center justify-center'
          : 'w-16 h-16 flex items-center justify-center rounded overflow-hidden',
        'relative',
        hasThumbnail ? 'cursor-pointer' : '',
      ]"
      @click="handleThumbnailClick"
    >
      <img
        v-if="hasThumbnail && thumbnailUrl"
        :src="thumbnailUrl"
        :alt="displayName"
        class="object-cover w-full h-full rounded"
        @error="thumbnailUrl = null"
      />
      <div
        v-else-if="hasThumbnail && thumbLoading"
        :class="
          view === 'list'
            ? 'w-6 h-6 rounded bg-gray-200 dark:bg-gray-700 animate-pulse'
            : 'w-full h-full rounded bg-gray-200 dark:bg-gray-700 animate-pulse'
        "
      />
      <UIcon
        v-else
        :name="iconName"
        :class="[iconClass, view === 'list' ? 'w-5 h-5' : 'w-8 h-8']"
      />
      <!-- Play badge for videos -->
      <div
        v-if="isVideo"
        class="absolute inset-0 flex items-center justify-center pointer-events-none"
      >
        <UIcon
          name="i-lucide-play"
          class="text-white drop-shadow"
          :class="view === 'list' ? 'w-3.5 h-3.5' : 'w-6 h-6'"
        />
      </div>
    </div>

    <!-- Name (with inline rename) -->
    <div :class="view === 'list' ? 'flex-1 min-w-0' : 'w-full text-center'">
      <div v-if="renaming" class="flex items-center w-full" @click.stop>
        <input
          ref="renameInput"
          v-model="renameValue"
          class="flex-1 min-w-0 text-sm border border-primary-500 rounded-l px-1 py-0.5 bg-white dark:bg-gray-900 outline-none"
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
      <button
        v-else
        class="text-sm font-medium truncate w-full text-left group-hover:text-primary-500 transition-colors"
        :title="displayName"
      >
        {{ displayName }}
      </button>
    </div>

    <!-- List view: metadata + actions -->
    <template v-if="view === 'list'">
      <span class="text-xs text-gray-400 flex-shrink-0 w-16 text-right">
        {{ fileSize ?? "" }}
      </span>
      <span
        class="text-xs text-gray-400 flex-shrink-0 w-24 text-right hidden sm:block"
      >
        {{ fileDate }}
      </span>
      <div
        class="flex items-center gap-0.5 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <UButton
          v-if="!isFolder"
          size="xs"
          variant="ghost"
          icon="i-lucide-download"
          :loading="deleting"
          title="Download"
          @click.stop="emit('download')"
        />
        <UButton
          v-else-if="resolvedCanDownloadFolder"
          size="xs"
          variant="ghost"
          icon="i-lucide-folder-down"
          title="Download as zip"
          @click.stop="emit('download')"
        />
        <UButton
          v-if="resolvedCanMove && canMoveUp"
          size="xs"
          variant="ghost"
          icon="i-lucide-folder-up"
          title="Move to parent"
          @click.stop="emit('moveUp')"
        />
        <UButton
          v-if="resolvedCanMove"
          size="xs"
          variant="ghost"
          icon="i-lucide-folder-input"
          title="Move to"
          @click.stop="emit('move')"
        />
        <UButton
          v-if="resolvedCanRename"
          size="xs"
          variant="ghost"
          icon="i-lucide-pencil"
          title="Rename"
          @click.stop="startRename"
        />
        <UButton
          v-if="resolvedShowShare"
          size="xs"
          variant="ghost"
          icon="i-lucide-share-2"
          title="Share"
          @click.stop="emit('share')"
        />
        <UButton
          v-if="resolvedCanDelete"
          size="xs"
          variant="ghost"
          color="error"
          icon="i-lucide-trash-2"
          :loading="deleting"
          title="Delete"
          @click.stop="emit('delete')"
        />
      </div>
    </template>

    <!-- Grid view: metadata + dropdown -->
    <template v-else>
      <div class="w-full flex items-center justify-between gap-1">
        <span class="text-xs text-gray-400 truncate">
          {{ fileSize ?? fileDate }}
        </span>
        <UDropdownMenu v-if="hasDropdownActions" :items="dropdownItems">
          <UButton
            size="xs"
            variant="ghost"
            icon="i-lucide-more-horizontal"
            class="opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
            @click.stop
          />
        </UDropdownMenu>
      </div>
    </template>
  </li>
</template>
