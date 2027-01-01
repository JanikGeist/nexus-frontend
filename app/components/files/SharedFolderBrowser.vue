<script setup lang="ts">
import { useSharedFileBrowser } from "~/composables/useSharedFileBrowser";
import type { SharePermissions } from "~/composables/sharing.types";
import {
  FILE_TYPE_OPTIONS,
  type Folder,
  type FileItem,
} from "~/composables/files.types";

const props = defineProps<{
  rootFolderId: string;
  accessToken: string;
  mode: "public" | "user";
  permissions?: SharePermissions | null;
  rootFolderName?: string;
  refreshAccessToken?: () => Promise<string>;
}>();

const {
  folders,
  files,
  folderStack,
  loading,
  loadingMore,
  uploading,
  uploadStatuses,
  deletingId,
  fileType,
  setFileType,
  hasMoreFolders,
  hasMoreFiles,
  enterFolder,
  navigateTo,
  goRoot,
  loadMoreFolders,
  loadMoreFiles,
  uploadFiles,
  downloadFile,
  getDownloadUrl,
  getVideoUrl,
  getThumbnailUrl,
  deleteFile,
  renameFile,
  moveFile,
  deleteSubfolder,
  renameSubfolder,
  moveSubfolder,
  fetchSharedChildren,
} = useSharedFileBrowser({
  rootFolderId: props.rootFolderId,
  accessToken: props.accessToken,
  mode: props.mode,
  refreshAccessToken: props.refreshAccessToken,
});

// ── Permissions ────────────────────────────────────────────────────────────
const canWrite = computed(() => props.permissions?.write ?? false);
const canDelete = computed(() => props.permissions?.delete ?? false);
const canModify = computed(() => props.permissions?.modify ?? false);
// Pass false for actions the grantee cannot perform; FileBrowserItem falls back to !readonly
const readonly = computed(
  () => !canWrite.value && !canDelete.value && !canModify.value,
);

// ── Type filter ────────────────────────────────────────────────────────────
const currentType = computed(
  () =>
    FILE_TYPE_OPTIONS.find((o) => o.value === fileType.value) ??
    FILE_TYPE_OPTIONS[0]!,
);
const typeItems = computed(() => [
  FILE_TYPE_OPTIONS.map((o) => ({
    label: o.label,
    icon: o.icon,
    onSelect: () => setFileType(o.value),
  })),
]);

// ── View ───────────────────────────────────────────────────────────────────
const view = ref<"list" | "grid" | "gallery">("gallery");

// ── Navigation ─────────────────────────────────────────────────────────────
const canMoveUp = computed(() => folderStack.value.length > 0);
// Parent for "move up": one level above current, or share root when at depth 1
const parentFolderId = computed<string>(
  () => folderStack.value.at(-2)?.id ?? props.rootFolderId,
);

// ── Selection ──────────────────────────────────────────────────────────────
const selectedIds = ref<Set<string>>(new Set());
const selectedIdsArray = computed(() => [...selectedIds.value]);
const selectedFolders = computed(() =>
  folders.value.filter((f) => selectedIds.value.has(f.id)),
);
const selectedFiles = computed(() =>
  files.value.filter((f) => selectedIds.value.has(f.id)),
);
const totalVisible = computed(() => folders.value.length + files.value.length);

function toggleSelect(id: string) {
  const next = new Set(selectedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  selectedIds.value = next;
}
function selectAll() {
  selectedIds.value = new Set([
    ...folders.value.map((f) => f.id),
    ...files.value.map((f) => f.id),
  ]);
}
function clearSelection() {
  selectedIds.value = new Set();
}
watch(folderStack, clearSelection);

function wrappedEnterFolder(folder: Folder) {
  clearSelection();
  enterFolder(folder);
}
function wrappedNavigateTo(index: number) {
  clearSelection();
  navigateTo(index);
}
function wrappedGoRoot() {
  clearSelection();
  goRoot();
}

// ── Delete confirmation ────────────────────────────────────────────────────
const confirmDeleteOpen = ref(false);
const confirmDeleteTitle = ref("");
const confirmDeleteMessage = ref("");
const pendingDelete = ref<(() => Promise<void>) | null>(null);

function handleDeleteFolder(folder: Folder) {
  confirmDeleteTitle.value = `Delete "${folder.name}"`;
  confirmDeleteMessage.value =
    "All subfolders and files inside will also be permanently deleted. This cannot be undone.";
  pendingDelete.value = () => deleteSubfolder(folder);
  confirmDeleteOpen.value = true;
}

function handleDeleteFile(file: FileItem) {
  confirmDeleteTitle.value = `Delete "${file.filename}"`;
  confirmDeleteMessage.value =
    "This file will be permanently deleted. This cannot be undone.";
  pendingDelete.value = () => deleteFile(file);
  confirmDeleteOpen.value = true;
}

async function confirmDelete() {
  confirmDeleteOpen.value = false;
  await pendingDelete.value?.();
  pendingDelete.value = null;
}

// ── Move modal ─────────────────────────────────────────────────────────────
const moveOpen = ref(false);
const pendingMoveItem = ref<Folder | FileItem | null>(null);
const pendingMoveType = ref<"folder" | "file">("file");
const bulkMoveActive = ref(false);

const moveExcludeId = computed(() => {
  if (bulkMoveActive.value) return undefined;
  return pendingMoveType.value === "folder"
    ? (pendingMoveItem.value as Folder | null)?.id
    : undefined;
});

function handleMoveFile(file: FileItem) {
  pendingMoveItem.value = file;
  pendingMoveType.value = "file";
  bulkMoveActive.value = false;
  moveOpen.value = true;
}

function handleMoveFolder(folder: Folder) {
  pendingMoveItem.value = folder;
  pendingMoveType.value = "folder";
  bulkMoveActive.value = false;
  moveOpen.value = true;
}

// null from the modal means "share root" (the picker's top level)
async function confirmMove(targetFolderId: string | null) {
  const target = targetFolderId ?? props.rootFolderId;
  if (bulkMoveActive.value) {
    await handleBulkMoveConfirm(target);
    return;
  }
  if (!pendingMoveItem.value) return;
  if (pendingMoveType.value === "file")
    await moveFile(pendingMoveItem.value as FileItem, target);
  else await moveSubfolder(pendingMoveItem.value as Folder, target);
  pendingMoveItem.value = null;
}

async function handleDropMove(
  sourceId: string,
  sourceType: "file" | "folder",
  targetFolderId: string | null,
) {
  // null = breadcrumb root = share root
  const target = targetFolderId ?? props.rootFolderId;
  if (sourceType === "file") {
    const file = files.value.find((f) => f.id === sourceId);
    if (file) await moveFile(file, target);
  } else {
    const folder = folders.value.find((f) => f.id === sourceId);
    if (folder) await moveSubfolder(folder, target);
  }
  clearSelection();
}

async function handleMoveUpFile(file: FileItem) {
  await moveFile(file, parentFolderId.value);
}
async function handleMoveUpFolder(folder: Folder) {
  await moveSubfolder(folder, parentFolderId.value);
}

// ── Bulk actions ───────────────────────────────────────────────────────────
const bulkWorking = ref(false);

function handleBulkDelete() {
  const fCount = selectedFolders.value.length;
  const fiCount = selectedFiles.value.length;
  const parts: string[] = [];
  if (fCount) parts.push(`${fCount} folder${fCount !== 1 ? "s" : ""}`);
  if (fiCount) parts.push(`${fiCount} file${fiCount !== 1 ? "s" : ""}`);
  confirmDeleteTitle.value = `Delete ${parts.join(" and ")}`;
  confirmDeleteMessage.value =
    "All selected items will be permanently deleted. This cannot be undone.";
  pendingDelete.value = async () => {
    bulkWorking.value = true;
    try {
      for (const folder of selectedFolders.value) await deleteSubfolder(folder);
      for (const file of selectedFiles.value) await deleteFile(file);
      clearSelection();
    } finally {
      bulkWorking.value = false;
    }
  };
  confirmDeleteOpen.value = true;
}

function handleBulkMove() {
  bulkMoveActive.value = true;
  pendingMoveItem.value = null;
  moveOpen.value = true;
}

async function handleBulkMoveConfirm(target: string) {
  bulkWorking.value = true;
  try {
    for (const folder of selectedFolders.value)
      await moveSubfolder(folder, target);
    for (const file of selectedFiles.value) await moveFile(file, target);
    clearSelection();
  } finally {
    bulkWorking.value = false;
    bulkMoveActive.value = false;
  }
}

async function handleBulkDownload() {
  bulkWorking.value = true;
  try {
    for (const file of selectedFiles.value) {
      const url = await getDownloadUrl(file.id);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.filename;
      a.click();
    }
  } finally {
    bulkWorking.value = false;
  }
}

// ── Media preview (image modal + video player) ──────────────────────────────
const previewOpen = ref(false);
const previewFile = ref<FileItem | null>(null);
const galleryImages = computed(() =>
  files.value.filter((f) => f.contentType.startsWith("image/")),
);

const videoPreviewOpen = ref(false);
const videoPreviewFile = ref<FileItem | null>(null);

function handlePreview(file: FileItem) {
  if (file.contentType.startsWith("video/")) {
    videoPreviewFile.value = file;
    videoPreviewOpen.value = true;
  } else {
    previewFile.value = file;
    previewOpen.value = true;
  }
}

function handlePreviewDelete(file: FileItem) {
  previewOpen.value = false;
  videoPreviewOpen.value = false;
  handleDeleteFile(file);
}

function handlePreviewMove(file: FileItem) {
  previewOpen.value = false;
  videoPreviewOpen.value = false;
  handleMoveFile(file);
}

// ── Upload (picker + drop zone → verify dialog) ──────────────────────────────
const dragCounter = ref(0);
const isDragOver = computed(() => dragCounter.value > 0 && canWrite.value);

// Files selected (via picker or drop) awaiting confirmation in the dialog.
const stagedFiles = ref<File[]>([]);
const uploadModalOpen = ref(false);

function stageFiles(list: FileList | null | undefined) {
  if (!canWrite.value || !list?.length) return;
  stagedFiles.value = Array.from(list);
  uploadModalOpen.value = true;
}

function removeStaged(index: number) {
  stagedFiles.value = stagedFiles.value.filter((_, i) => i !== index);
  if (!stagedFiles.value.length) uploadModalOpen.value = false;
}

function handleUploadModalOpen(open: boolean) {
  uploadModalOpen.value = open;
  if (!open) stagedFiles.value = [];
}

async function confirmUpload() {
  if (!stagedFiles.value.length) return;
  await uploadFiles(stagedFiles.value);
  stagedFiles.value = [];
  uploadModalOpen.value = false;
}

function onDragEnter(e: DragEvent) {
  if (!canWrite.value || !e.dataTransfer?.types.includes("Files")) return;
  dragCounter.value++;
}
function onDragLeave() {
  dragCounter.value = Math.max(0, dragCounter.value - 1);
}
function onDrop(e: DragEvent) {
  e.preventDefault();
  dragCounter.value = 0;
  stageFiles(e.dataTransfer?.files);
}
</script>

<template>
  <div
    class="max-w-5xl relative"
    @dragenter="onDragEnter"
    @dragleave="onDragLeave"
    @dragover.prevent
    @drop="onDrop"
  >
    <!-- Drag & drop upload overlay -->
    <Transition name="fade">
      <div
        v-if="isDragOver"
        class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-primary-500 bg-primary-50/80 dark:bg-primary-900/40 pointer-events-none"
      >
        <UIcon
          name="i-lucide-upload-cloud"
          class="w-10 h-10 text-primary-500"
        />
        <span class="text-sm font-medium text-primary-600 dark:text-primary-400"
          >Drop files to upload</span
        >
      </div>
    </Transition>

    <!-- Breadcrumb -->
    <FilesFileBreadcrumb
      :stack="folderStack"
      :root-label="rootFolderName ?? 'Shared Folder'"
      @navigate="wrappedNavigateTo"
      @root="wrappedGoRoot"
      @drop-move="handleDropMove"
    />

    <!-- Toolbar -->
    <div class="mb-4 flex items-center gap-2">
      <template v-if="canWrite">
        <!-- Native label opens the picker on all browsers/mobile (no JS .click()) -->
        <label class="contents">
          <input
            type="file"
            multiple
            class="sr-only"
            :disabled="uploading"
            @change="
              (e) => {
                stageFiles((e.target as HTMLInputElement).files);
                (e.target as HTMLInputElement).value = '';
              }
            "
          />
          <UButton
            as="span"
            size="sm"
            icon="i-lucide-upload"
            :loading="uploading"
            class="cursor-pointer"
          >
            Upload
          </UButton>
        </label>
      </template>
      <div class="flex-1" />
      <UDropdownMenu :items="typeItems">
        <UButton
          size="sm"
          variant="outline"
          :icon="currentType.icon"
          :label="currentType.label"
          trailing-icon="i-lucide-chevron-down"
          title="Filter by type"
        />
      </UDropdownMenu>
      <div
        class="flex border border-gray-200 dark:border-gray-700 rounded-md overflow-hidden"
      >
        <UButton
          size="sm"
          :variant="view === 'list' ? 'solid' : 'ghost'"
          icon="i-lucide-list"
          class="rounded-none"
          title="List view"
          @click="view = 'list'"
        />
        <UButton
          size="sm"
          :variant="view === 'grid' ? 'solid' : 'ghost'"
          icon="i-lucide-layout-grid"
          class="rounded-none"
          title="Grid view"
          @click="view = 'grid'"
        />
        <UButton
          size="sm"
          :variant="view === 'gallery' ? 'solid' : 'ghost'"
          icon="i-lucide-images"
          class="rounded-none"
          title="Gallery view"
          @click="view = 'gallery'"
        />
      </div>
    </div>

    <!-- Bulk action bar -->
    <FilesFileBulkActionBar
      v-if="selectedIds.size > 0 && view !== 'gallery'"
      :selected-count="selectedIds.size"
      :file-count="selectedFiles.length"
      :folder-count="selectedFolders.length"
      :total-count="totalVisible"
      :bulk-working="bulkWorking"
      :show-share="false"
      :show-move="canModify"
      :show-delete="canDelete"
      @delete="handleBulkDelete"
      @move="handleBulkMove"
      @download="handleBulkDownload"
      @select-all="selectAll"
      @clear="clearSelection"
    />

    <!-- Content -->
    <FilesFileBrowserContent
      :folders="folders"
      :files="files"
      :loading="loading"
      :view="view"
      :deleting-id="deletingId"
      :readonly="readonly"
      :can-rename="canModify"
      :can-move="canModify"
      :can-delete="canDelete"
      :show-share="false"
      :can-download-folder="false"
      :can-move-up="canMoveUp"
      :selected-ids="selectedIdsArray"
      :thumbnail-url-fetcher="getThumbnailUrl"
      @enter-folder="wrappedEnterFolder"
      @delete-folder="handleDeleteFolder"
      @delete-file="handleDeleteFile"
      @download="downloadFile"
      @rename-file="renameFile"
      @rename-folder="renameSubfolder"
      @move-file="handleMoveFile"
      @move-folder="handleMoveFolder"
      @move-up-file="handleMoveUpFile"
      @move-up-folder="handleMoveUpFolder"
      @share-file="() => {}"
      @share-folder="() => {}"
      @drop-move="handleDropMove"
      @toggle-select="toggleSelect"
      @select="downloadFile"
      @preview="handlePreview"
    />

    <!-- Load more -->
    <div
      v-if="hasMoreFolders || hasMoreFiles"
      class="flex gap-2 mt-4 justify-center"
    >
      <UButton
        v-if="hasMoreFolders"
        variant="ghost"
        size="sm"
        :loading="loadingMore"
        @click="loadMoreFolders"
      >
        Load more folders
      </UButton>
      <UButton
        v-if="hasMoreFiles"
        variant="ghost"
        size="sm"
        :loading="loadingMore"
        @click="loadMoreFiles"
      >
        Load more files
      </UButton>
    </div>

    <!-- Modals -->
    <FilesDeleteConfirmModal
      :open="confirmDeleteOpen"
      :title="confirmDeleteTitle"
      :message="confirmDeleteMessage"
      @update:open="confirmDeleteOpen = $event"
      @confirm="confirmDelete"
    />

    <FilesMoveItemModal
      :open="moveOpen"
      :exclude-id="moveExcludeId"
      :fetch-children="fetchSharedChildren"
      @update:open="moveOpen = $event"
      @confirm="confirmMove"
    />

    <FilesImagePreviewModal
      :open="previewOpen"
      :file="previewFile"
      :files="galleryImages"
      :download-url-fetcher="getDownloadUrl"
      :can-rename="canModify"
      :can-move="canModify"
      :can-delete="canDelete"
      :show-share="false"
      @update:open="previewOpen = $event"
      @download="downloadFile"
      @rename="renameFile"
      @move="handlePreviewMove"
      @delete="handlePreviewDelete"
    />

    <FilesVideoPreviewModal
      :open="videoPreviewOpen"
      :file="videoPreviewFile"
      :video-url-fetcher="getVideoUrl"
      :can-rename="canModify"
      :can-move="canModify"
      :can-delete="canDelete"
      :show-share="false"
      @update:open="videoPreviewOpen = $event"
      @download="downloadFile"
      @rename="renameFile"
      @move="handlePreviewMove"
      @delete="handlePreviewDelete"
    />

    <FilesUploadConfirmModal
      :open="uploadModalOpen"
      :files="stagedFiles"
      :uploading="uploading"
      :statuses="uploadStatuses"
      @update:open="handleUploadModalOpen"
      @remove="removeStaged"
      @confirm="confirmUpload"
    />
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.15s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
