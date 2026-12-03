<script setup lang="ts">
import type { Folder, FileItem } from "~/composables/files.types";

const props = withDefaults(
  defineProps<{
    folders: Folder[];
    files: FileItem[];
    loading: boolean;
    view: "list" | "grid" | "gallery";
    deletingId: string | null;
    readonly: boolean;
    canMoveUp: boolean;
    selectedIds: string[];
    thumbnailUrlFetcher: (id: string, size?: number) => Promise<string>;
    canRename?: boolean;
    canMove?: boolean;
    canDelete?: boolean;
    showShare?: boolean;
    canDownloadFolder?: boolean;
  }>(),
  {
    canRename: true,
    canMove: true,
    canDelete: true,
    showShare: true,
    canDownloadFolder: true,
  },
);

const emit = defineEmits<{
  enterFolder: [folder: Folder];
  deleteFolder: [folder: Folder];
  deleteFile: [file: FileItem];
  download: [file: FileItem];
  downloadFolder: [folder: Folder];
  renameFile: [file: FileItem, newName: string];
  renameFolder: [folder: Folder, newName: string];
  moveFile: [file: FileItem];
  moveFolder: [folder: Folder];
  moveUpFile: [file: FileItem];
  moveUpFolder: [folder: Folder];
  shareFile: [file: FileItem];
  shareFolder: [folder: Folder];
  dropMove: [
    sourceId: string,
    sourceType: "file" | "folder",
    targetFolderId: string,
  ];
  toggleSelect: [id: string];
  select: [file: FileItem];
  preview: [file: FileItem];
}>();

// Gallery shows media that has a thumbnail — images and videos.
const mediaFiles = computed(() =>
  props.files.filter(
    (f) =>
      f.contentType.startsWith("image/") || f.contentType.startsWith("video/"),
  ),
);
</script>

<template>
  <!-- Loading state -->
  <div v-if="loading" class="flex justify-center py-16">
    <UIcon
      name="i-lucide-loader-circle"
      class="animate-spin text-2xl text-gray-400"
    />
  </div>

  <!-- Empty state -->
  <div
    v-else-if="folders.length === 0 && files.length === 0"
    class="text-center text-gray-400 text-sm py-16 border border-dashed rounded-lg"
  >
    This folder is empty. Create a folder or upload a file to get started.
  </div>

  <!-- Items -->
  <template v-else>
    <!-- List layout -->
    <UCard v-if="view === 'list'" class="overflow-hidden">
      <ul class="divide-y divide-gray-100 dark:divide-gray-800 -my-3">
        <FilesFileBrowserItem
          v-for="folder in folders"
          :key="folder.id"
          :item="folder"
          type="folder"
          view="list"
          :deleting="deletingId === folder.id"
          :readonly="readonly"
          :can-rename="canRename"
          :can-move="canMove"
          :can-delete="canDelete"
          :show-share="showShare"
          :skeleton="false"
          :can-move-up="canMoveUp"
          :selected="selectedIds.includes(folder.id)"
          :thumbnail-url-fetcher="thumbnailUrlFetcher"
          :can-download-folder="canDownloadFolder"
          @enter="emit('enterFolder', folder)"
          @download="emit('downloadFolder', folder)"
          @delete="emit('deleteFolder', folder)"
          @rename="emit('renameFolder', folder, $event)"
          @move="emit('moveFolder', folder)"
          @move-up="emit('moveUpFolder', folder)"
          @share="emit('shareFolder', folder)"
          @toggle-select="emit('toggleSelect', folder.id)"
          @drop-move="
            (sourceId, sourceType) =>
              emit('dropMove', sourceId, sourceType, folder.id)
          "
        />
        <FilesFileBrowserItem
          v-for="file in files"
          :key="file.id"
          :item="file"
          type="file"
          view="list"
          :deleting="deletingId === file.id"
          :readonly="readonly"
          :can-rename="canRename"
          :can-move="canMove"
          :can-delete="canDelete"
          :show-share="showShare"
          :skeleton="false"
          :can-move-up="canMoveUp"
          :selected="selectedIds.includes(file.id)"
          :thumbnail-url-fetcher="thumbnailUrlFetcher"
          @download="emit('download', file)"
          @delete="emit('deleteFile', file)"
          @rename="emit('renameFile', file, $event)"
          @move="emit('moveFile', file)"
          @move-up="emit('moveUpFile', file)"
          @share="emit('shareFile', file)"
          @toggle-select="emit('toggleSelect', file.id)"
          @select="emit('select', file)"
          @preview="emit('preview', file)"
        />
      </ul>
    </UCard>

    <!-- Grid layout -->
    <div
      v-else-if="view === 'grid'"
      class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3"
    >
      <ul v-if="folders.length" class="contents">
        <FilesFileBrowserItem
          v-for="folder in folders"
          :key="folder.id"
          :item="folder"
          type="folder"
          view="grid"
          :deleting="deletingId === folder.id"
          :readonly="readonly"
          :can-rename="canRename"
          :can-move="canMove"
          :can-delete="canDelete"
          :show-share="showShare"
          :skeleton="false"
          :can-move-up="canMoveUp"
          :selected="selectedIds.includes(folder.id)"
          :thumbnail-url-fetcher="thumbnailUrlFetcher"
          :can-download-folder="canDownloadFolder"
          @enter="emit('enterFolder', folder)"
          @download="emit('downloadFolder', folder)"
          @delete="emit('deleteFolder', folder)"
          @rename="emit('renameFolder', folder, $event)"
          @move="emit('moveFolder', folder)"
          @move-up="emit('moveUpFolder', folder)"
          @share="emit('shareFolder', folder)"
          @toggle-select="emit('toggleSelect', folder.id)"
          @drop-move="
            (sourceId, sourceType) =>
              emit('dropMove', sourceId, sourceType, folder.id)
          "
        />
      </ul>
      <ul v-if="files.length" class="contents">
        <FilesFileBrowserItem
          v-for="file in files"
          :key="file.id"
          :item="file"
          type="file"
          view="grid"
          :deleting="deletingId === file.id"
          :readonly="readonly"
          :can-rename="canRename"
          :can-move="canMove"
          :can-delete="canDelete"
          :show-share="showShare"
          :skeleton="false"
          :can-move-up="canMoveUp"
          :selected="selectedIds.includes(file.id)"
          :thumbnail-url-fetcher="thumbnailUrlFetcher"
          @download="emit('download', file)"
          @delete="emit('deleteFile', file)"
          @rename="emit('renameFile', file, $event)"
          @move="emit('moveFile', file)"
          @move-up="emit('moveUpFile', file)"
          @share="emit('shareFile', file)"
          @toggle-select="emit('toggleSelect', file.id)"
          @select="emit('select', file)"
          @preview="emit('preview', file)"
        />
      </ul>
    </div>
    <!-- Gallery layout — media (images + videos) -->
    <template v-else>
      <div
        v-if="mediaFiles.length === 0"
        class="text-center text-gray-400 text-sm py-16 border border-dashed rounded-lg"
      >
        No media in this folder.
      </div>
      <ul
        v-else
        class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-1.5"
      >
        <FilesGalleryItem
          v-for="file in mediaFiles"
          :key="file.id"
          :file="file"
          :deleting="deletingId === file.id"
          :readonly="readonly"
          :can-rename="canRename"
          :can-move="canMove"
          :can-delete="canDelete"
          :show-share="showShare"
          :thumbnail-url-fetcher="thumbnailUrlFetcher"
          @preview="emit('preview', file)"
          @download="emit('download', file)"
          @delete="emit('deleteFile', file)"
          @rename="emit('renameFile', file, $event)"
          @move="emit('moveFile', file)"
          @share="emit('shareFile', file)"
        />
      </ul>
    </template>
  </template>
</template>
