<script setup lang="ts">
import { useFileBrowser } from "~/composables/useFileBrowser";
import type { FileBrowserConfig } from "~/composables/useFileBrowser";
import type { Folder, FileItem } from "~/composables/files.types";

const props = defineProps<{
  mode: "user" | "admin";
  userId?: string;
  /** Hides upload and new folder; browse and download still work */
  readonly?: boolean;
  /** Emits 'select' instead of triggering download when a file is clicked */
  selectable?: boolean;
  /** Tighter spacing for embedded/modal use */
  compact?: boolean;
  /** Override the root breadcrumb label (defaults to "{username}'s Files") */
  rootLabel?: string;
}>();

const emit = defineEmits<{
  select: [file: FileItem];
}>();

const config: FileBrowserConfig = {
  mode: props.mode,
  userId: props.userId,
};

const { user } = useAuth();

const breadcrumbRootLabel = computed(
  () =>
    props.rootLabel ??
    (user.value ? `${user.value.username}'s Files` : "My Files"),
);

const {
  folders,
  files,
  folderStack,
  loading,
  loadingMore,
  uploading,
  uploadStatuses,
  creatingFolder,
  deletingId,
  view,
  fileType,
  setFileType,
  canUpload,
  hasMoreFolders,
  hasMoreFiles,
  enterFolder,
  navigateTo,
  goRoot,
  loadMoreFolders,
  loadMoreFiles,
  createFolder,
  uploadFiles,
  downloadFile,
  downloadFolderZip,
  getDownloadUrl,
  getThumbnailUrl,
  deleteFile,
  deleteFolder,
  renameFile,
  renameFolder,
  moveFile,
  moveFolder,
  fetchFolderChildren,
  bulkDeleteFolders,
  bulkDeleteFiles,
  bulkMoveFolders,
  bulkMoveFiles,
} = useFileBrowser(config);

const showUpload = computed(() => !props.readonly && canUpload.value);

// Parent folder id for "move up" — null when at root or one level deep (parent is root)
const canMoveUp = computed(() => folderStack.value.length > 0);
const parentFolderId = computed<string | null>(
  () => folderStack.value.at(-2)?.id ?? null,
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

// Clear selection whenever the folder changes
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

// ── Delete folder confirmation ─────────────────────────────────────────────
const confirmDeleteOpen = ref(false);
const confirmDeleteTitle = ref("");
const confirmDeleteMessage = ref("");
const pendingDelete = ref<(() => Promise<void>) | null>(null);

function handleDeleteFolder(folder: Folder) {
  confirmDeleteTitle.value = `Delete "${folder.name}"`;
  confirmDeleteMessage.value =
    "All subfolders and files inside will also be permanently deleted. This cannot be undone.";
  pendingDelete.value = () => deleteFolder(folder, true);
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

// ── File select / download ─────────────────────────────────────────────────
function handleFileSelect(file: FileItem) {
  if (props.selectable) {
    emit("select", file);
  } else {
    downloadFile(file);
  }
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

async function confirmMove(targetFolderId: string | null) {
  if (bulkMoveActive.value) {
    await handleBulkMoveConfirm(targetFolderId);
    return;
  }
  if (!pendingMoveItem.value) return;
  if (pendingMoveType.value === "file") {
    await moveFile(pendingMoveItem.value as FileItem, targetFolderId);
  } else {
    await moveFolder(pendingMoveItem.value as Folder, targetFolderId);
  }
  pendingMoveItem.value = null;
}

async function handleDropMove(
  sourceId: string,
  sourceType: "file" | "folder",
  targetFolderId: string | null,
) {
  if (sourceType === "file") {
    const file = files.value.find((f) => f.id === sourceId);
    if (file) await moveFile(file, targetFolderId);
  } else {
    const folder = folders.value.find((f) => f.id === sourceId);
    if (folder) await moveFolder(folder, targetFolderId);
  }
  clearSelection();
}

async function handleMoveUpFile(file: FileItem) {
  await moveFile(file, parentFolderId.value);
}

async function handleMoveUpFolder(folder: Folder) {
  await moveFolder(folder, parentFolderId.value);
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
    "All selected items will be permanently deleted, including any subfolders and files inside selected folders. This cannot be undone.";
  pendingDelete.value = async () => {
    bulkWorking.value = true;
    try {
      const folderIds = selectedFolders.value.map((f) => f.id);
      const fileIds = selectedFiles.value.map((f) => f.id);
      if (folderIds.length) await bulkDeleteFolders(folderIds);
      if (fileIds.length) await bulkDeleteFiles(fileIds);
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

async function handleBulkMoveConfirm(targetFolderId: string | null) {
  bulkWorking.value = true;
  try {
    const folderIds = selectedFolders.value.map((f) => f.id);
    const fileIds = selectedFiles.value.map((f) => f.id);
    if (folderIds.length) await bulkMoveFolders(folderIds, targetFolderId);
    if (fileIds.length) await bulkMoveFiles(fileIds, targetFolderId);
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
const previewCanModify = computed(() => !props.readonly);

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

// Delete/move/share from inside the preview: close the fullscreen preview first
// so its overlay doesn't sit above the confirmation/picker modals.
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

function handlePreviewShare(file: FileItem) {
  previewOpen.value = false;
  videoPreviewOpen.value = false;
  handleShareFile(file);
}

// ── Share modal ────────────────────────────────────────────────────────────
const shareOpen = ref(false);
// The share modal (TipTap editor, QR encoder) is a lazy chunk, mounted on its
// first open and kept afterwards so it can animate closed.
const shareMounted = ref(false);
watch(shareOpen, (open) => {
  if (open) shareMounted.value = true;
});
const shareResourceType = ref<"file" | "folder">("file");
const shareResourceId = ref("");
const shareResourceName = ref("");

function handleShareFile(file: FileItem) {
  shareResourceType.value = "file";
  shareResourceId.value = file.id;
  shareResourceName.value = file.filename;
  shareOpen.value = true;
}

function handleShareFolder(folder: Folder) {
  shareResourceType.value = "folder";
  shareResourceId.value = folder.id;
  shareResourceName.value = folder.name;
  shareOpen.value = true;
}

// ── Upload (picker + drop zone → verify dialog) ─────────────────────────────
const dragCounter = ref(0);
const isDragOver = computed(() => dragCounter.value > 0 && showUpload.value);

// Files selected (via picker or drop) awaiting confirmation in the dialog.
const stagedFiles = ref<File[]>([]);
const uploadModalOpen = ref(false);

function stageFiles(list: FileList | null | undefined) {
  if (!showUpload.value || !list?.length) return;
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
  if (!showUpload.value || !e.dataTransfer?.types.includes("Files")) return;
  dragCounter.value++;
}

function onDragLeave() {
  dragCounter.value = Math.max(0, dragCounter.value - 1);
}

function onDrop(e: DragEvent) {
  e.preventDefault();
  dragCounter.value = 0;
  if (!showUpload.value) return;
  stageFiles(e.dataTransfer?.files);
}
</script>

<template>
  <div
    :class="compact ? 'relative' : 'max-w-5xl relative'"
    @dragenter="onDragEnter"
    @dragleave="onDragLeave"
    @dragover.prevent
    @drop="onDrop"
  >
    <!-- Drag & drop overlay -->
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

    <FilesFileBreadcrumb
      :stack="folderStack"
      :root-label="breadcrumbRootLabel"
      @navigate="wrappedNavigateTo"
      @root="wrappedGoRoot"
      @drop-move="handleDropMove"
    />

    <FilesFileBrowserToolbar
      :view="view"
      :file-type="fileType"
      :readonly="!showUpload"
      :uploading="uploading || creatingFolder"
      :can-upload="canUpload"
      @view-change="view = $event"
      @file-type-change="setFileType"
      @upload="stageFiles"
      @new-folder="createFolder"
    />

    <!-- Bulk action bar -->
    <FilesFileBulkActionBar
      v-if="selectedIds.size > 0 && view !== 'gallery'"
      :selected-count="selectedIds.size"
      :file-count="selectedFiles.length"
      :folder-count="selectedFolders.length"
      :total-count="totalVisible"
      :bulk-working="bulkWorking"
      @delete="handleBulkDelete"
      @move="handleBulkMove"
      @download="handleBulkDownload"
      @share="
        selectedFolders.length === 1 && handleShareFolder(selectedFolders[0]!)
      "
      @select-all="selectAll"
      @clear="clearSelection"
    />

    <FilesFileBrowserContent
      :folders="folders"
      :files="files"
      :loading="loading"
      :view="view"
      :deleting-id="deletingId"
      :readonly="!!readonly"
      :can-move-up="canMoveUp"
      :selected-ids="selectedIdsArray"
      :thumbnail-url-fetcher="getThumbnailUrl"
      @enter-folder="wrappedEnterFolder"
      @delete-folder="handleDeleteFolder"
      @delete-file="handleDeleteFile"
      @download="downloadFile"
      @download-folder="downloadFolderZip"
      @rename-file="renameFile"
      @rename-folder="renameFolder"
      @move-file="handleMoveFile"
      @move-folder="handleMoveFolder"
      @move-up-file="handleMoveUpFile"
      @move-up-folder="handleMoveUpFolder"
      @share-file="handleShareFile"
      @share-folder="handleShareFolder"
      @drop-move="handleDropMove"
      @toggle-select="toggleSelect"
      @select="handleFileSelect"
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
      :fetch-children="fetchFolderChildren"
      @update:open="moveOpen = $event"
      @confirm="confirmMove"
    />

    <LazyFilesShareModal
      v-if="!readonly && shareMounted"
      :open="shareOpen"
      :resource-type="shareResourceType"
      :resource-id="shareResourceId"
      :resource-name="shareResourceName"
      @update:open="shareOpen = $event"
    />

    <FilesImagePreviewModal
      :open="previewOpen"
      :file="previewFile"
      :files="galleryImages"
      :download-url-fetcher="getDownloadUrl"
      :can-rename="previewCanModify"
      :can-move="previewCanModify"
      :can-delete="previewCanModify"
      :show-share="previewCanModify"
      @update:open="previewOpen = $event"
      @download="downloadFile"
      @rename="renameFile"
      @move="handlePreviewMove"
      @share="handlePreviewShare"
      @delete="handlePreviewDelete"
    />

    <FilesVideoPreviewModal
      :open="videoPreviewOpen"
      :file="videoPreviewFile"
      :video-url-fetcher="getDownloadUrl"
      :can-rename="previewCanModify"
      :can-move="previewCanModify"
      :can-delete="previewCanModify"
      :show-share="previewCanModify"
      @update:open="videoPreviewOpen = $event"
      @download="downloadFile"
      @rename="renameFile"
      @move="handlePreviewMove"
      @share="handlePreviewShare"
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
