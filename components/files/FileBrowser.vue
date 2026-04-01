<script setup lang="ts">
import { useFileBrowser } from '~/composables/useFileBrowser'
import type { FileBrowserConfig } from '~/composables/useFileBrowser'
import type { Folder, FileItem } from '~/composables/files.types'

const props = defineProps<{
  mode: 'user' | 'admin'
  userId?: string
  /** Hides upload and new folder; browse and download still work */
  readonly?: boolean
  /** Emits 'select' instead of triggering download when a file is clicked */
  selectable?: boolean
  /** Tighter spacing for embedded/modal use */
  compact?: boolean
  /** Override the root breadcrumb label (defaults to "{username}'s Files") */
  rootLabel?: string
}>()

const emit = defineEmits<{
  select: [file: FileItem]
}>()

const config: FileBrowserConfig = {
  mode: props.mode,
  userId: props.userId,
}

const { user } = useAuth()

const breadcrumbRootLabel = computed(
  () => props.rootLabel ?? (user.value ? `${user.value.username}'s Files` : 'My Files'),
)

const {
  folders,
  files,
  folderStack,
  loading,
  loadingMore,
  uploading,
  creatingFolder,
  deletingId,
  view,
  canUpload,
  hasMoreFolders,
  hasMoreFiles,
  enterFolder,
  navigateTo,
  goRoot,
  loadMoreFolders,
  loadMoreFiles,
  createFolder,
  uploadFile,
  downloadFile,
  getDownloadUrl,
  deleteFile,
  deleteFolder,
  renameFile,
  renameFolder,
  moveFile,
  moveFolder,
  fetchFolderChildren,
} = useFileBrowser(config)

const showUpload = computed(() => !props.readonly && canUpload.value)

// Parent folder id for "move up" — null when at root or one level deep (parent is root)
const canMoveUp = computed(() => folderStack.value.length > 0)
const parentFolderId = computed<string | null>(
  () => folderStack.value.at(-2)?.id ?? null,
)

// ── Delete folder confirmation ─────────────────────────────────────────────
const confirmDeleteOpen = ref(false)
const confirmDeleteTitle = ref('')
const confirmDeleteMessage = ref('')
const pendingDelete = ref<(() => Promise<void>) | null>(null)

function handleDeleteFolder(folder: Folder) {
  confirmDeleteTitle.value = `Delete "${folder.name}"`
  confirmDeleteMessage.value = 'All subfolders and files inside will also be permanently deleted. This cannot be undone.'
  pendingDelete.value = () => deleteFolder(folder, true)
  confirmDeleteOpen.value = true
}

function handleDeleteFile(file: FileItem) {
  confirmDeleteTitle.value = `Delete "${file.filename}"`
  confirmDeleteMessage.value = 'This file will be permanently deleted. This cannot be undone.'
  pendingDelete.value = () => deleteFile(file)
  confirmDeleteOpen.value = true
}

async function confirmDelete() {
  confirmDeleteOpen.value = false
  await pendingDelete.value?.()
  pendingDelete.value = null
}

// ── Image preview ──────────────────────────────────────────────────────────
const previewOpen = ref(false)
const previewFile = ref<FileItem | null>(null)

function handlePreview(file: FileItem) {
  previewFile.value = file
  previewOpen.value = true
}

// ── File select / download ─────────────────────────────────────────────────
function handleFileSelect(file: FileItem) {
  if (props.selectable) {
    emit('select', file)
  }
  else {
    downloadFile(file)
  }
}

// ── Move modal ─────────────────────────────────────────────────────────────
const moveOpen = ref(false)
const pendingMoveItem = ref<Folder | FileItem | null>(null)
const pendingMoveType = ref<'folder' | 'file'>('file')

const moveExcludeId = computed(() =>
  pendingMoveType.value === 'folder' ? (pendingMoveItem.value as Folder | null)?.id : undefined,
)

function handleMoveFile(file: FileItem) {
  pendingMoveItem.value = file
  pendingMoveType.value = 'file'
  moveOpen.value = true
}

function handleMoveFolder(folder: Folder) {
  pendingMoveItem.value = folder
  pendingMoveType.value = 'folder'
  moveOpen.value = true
}

async function confirmMove(targetFolderId: string | null) {
  if (!pendingMoveItem.value) return
  if (pendingMoveType.value === 'file') {
    await moveFile(pendingMoveItem.value as FileItem, targetFolderId)
  }
  else {
    await moveFolder(pendingMoveItem.value as Folder, targetFolderId)
  }
  pendingMoveItem.value = null
}

async function handleDropMove(sourceId: string, sourceType: 'file' | 'folder', targetFolderId: string | null) {
  if (sourceType === 'file') {
    const file = files.value.find(f => f.id === sourceId)
    if (file) await moveFile(file, targetFolderId)
  }
  else {
    const folder = folders.value.find(f => f.id === sourceId)
    if (folder) await moveFolder(folder, targetFolderId)
  }
}

async function handleMoveUpFile(file: FileItem) {
  await moveFile(file, parentFolderId.value)
}

async function handleMoveUpFolder(folder: Folder) {
  await moveFolder(folder, parentFolderId.value)
}

// ── Drag & drop upload ─────────────────────────────────────────────────────
const dragCounter = ref(0)
const isDragOver = computed(() => dragCounter.value > 0 && showUpload.value)

function onDragEnter(e: DragEvent) {
  if (!showUpload.value || !e.dataTransfer?.types.includes('Files')) return
  dragCounter.value++
}

function onDragLeave() {
  dragCounter.value = Math.max(0, dragCounter.value - 1)
}

function onDrop(e: DragEvent) {
  e.preventDefault()
  dragCounter.value = 0
  if (!showUpload.value) return
  const droppedFiles = e.dataTransfer?.files
  if (!droppedFiles?.length) return
  for (const file of droppedFiles) uploadFile(file)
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
        <UIcon name="i-lucide-upload-cloud" class="w-10 h-10 text-primary-500" />
        <span class="text-sm font-medium text-primary-600 dark:text-primary-400">Drop files to upload</span>
      </div>
    </Transition>

    <FilesFileBreadcrumb
      :stack="folderStack"
      :root-label="breadcrumbRootLabel"
      @navigate="navigateTo"
      @root="goRoot"
      @drop-move="handleDropMove"
    />

    <FilesFileBrowserToolbar
      :view="view"
      :readonly="!showUpload"
      :uploading="uploading || creatingFolder"
      :can-upload="canUpload"
      @view-change="view = $event"
      @upload="uploadFile"
      @new-folder="createFolder"
    />

    <FilesFileBrowserContent
      :folders="folders"
      :files="files"
      :loading="loading"
      :view="view"
      :deleting-id="deletingId"
      :readonly="!!readonly"
      :can-move-up="canMoveUp"
      :download-url-fetcher="getDownloadUrl"
      @enter-folder="enterFolder"
      @delete-folder="handleDeleteFolder"
      @delete-file="handleDeleteFile"
      @download="downloadFile"
      @rename-file="renameFile"
      @rename-folder="renameFolder"
      @move-file="handleMoveFile"
      @move-folder="handleMoveFolder"
      @move-up-file="handleMoveUpFile"
      @move-up-folder="handleMoveUpFolder"
      @drop-move="handleDropMove"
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

    <FilesImagePreviewModal
      :open="previewOpen"
      :file="previewFile"
      :download-url-fetcher="getDownloadUrl"
      @update:open="previewOpen = $event"
      @download="downloadFile"
    />

    <FilesMoveItemModal
      :open="moveOpen"
      :exclude-id="moveExcludeId"
      :fetch-children="fetchFolderChildren"
      @update:open="moveOpen = $event"
      @confirm="confirmMove"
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
