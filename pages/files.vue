<script setup lang="ts">
const toast = useToast()

// --- Types ---

interface Folder {
  id: string
  name: string
  parentId: string | null
}

interface FileItem {
  id: string
  filename: string
  contentType: string
  sizeBytes: string
  createdAt: string
}

interface FolderPage { items: Folder[]; nextCursor: string | null }
interface FilePage { items: FileItem[]; nextCursor: string | null }

// --- State ---

const folderStack = ref<Folder[]>([]) // breadcrumb trail; empty = root
const folders = ref<Folder[]>([])
const files = ref<FileItem[]>([])
const loadingItems = ref(false)

const currentFolderId = computed(() => folderStack.value.at(-1)?.id ?? null)

// Create folder
const showNewFolder = ref(false)
const newFolderName = ref('')
const creatingFolder = ref(false)

// Upload
const fileInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)

// Delete
const deletingId = ref<string | null>(null)

// --- Load ---

async function loadItems() {
  loadingItems.value = true
  try {
    const folderId = currentFolderId.value
    const [fp, filep] = await Promise.all([
      folderId
        ? $fetch<FolderPage>(`/api/files/folders/${folderId}/children`)
        : $fetch<FolderPage>('/api/files/folders/root'),
      $fetch<FilePage>(`/api/files/files${folderId ? `?folderId=${folderId}` : ''}`),
    ])
    folders.value = fp.items
    files.value = filep.items
  }
  catch (err: unknown) {
    toast.add({ title: 'Failed to load', description: errorMessage(err), color: 'error' })
  }
  finally {
    loadingItems.value = false
  }
}

// --- Navigate ---

function enterFolder(folder: Folder) {
  folderStack.value.push(folder)
  loadItems()
}

function navigateTo(index: number) {
  folderStack.value = folderStack.value.slice(0, index + 1)
  loadItems()
}

function goRoot() {
  folderStack.value = []
  loadItems()
}

// --- Create folder ---

async function createFolder() {
  if (!newFolderName.value.trim()) return
  creatingFolder.value = true
  try {
    await $fetch('/api/files/folders', {
      method: 'POST',
      body: {
        name: newFolderName.value.trim(),
        ...(currentFolderId.value ? { parentId: currentFolderId.value } : {}),
      },
    })
    newFolderName.value = ''
    showNewFolder.value = false
    await loadItems()
    toast.add({ title: 'Folder created', color: 'success' })
  }
  catch (err: unknown) {
    toast.add({ title: 'Create failed', description: errorMessage(err), color: 'error' })
  }
  finally {
    creatingFolder.value = false
  }
}

// --- Upload ---

async function onFileSelected(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  uploading.value = true
  try {
    // 1. Request upload session
    const session = await $fetch<{
      uploadId: string
      signedUploadUrl: string
      requiredHeaders: Record<string, string>
    }>('/api/files/uploads/sessions', {
      method: 'POST',
      body: {
        filename: file.name,
        sizeBytes: file.size,
        contentType: file.type || 'application/octet-stream',
        ...(currentFolderId.value ? { folderId: currentFolderId.value } : {}),
      },
    })

    // 2. PUT file directly to MinIO via the presigned URL
    await fetch(session.signedUploadUrl, {
      method: 'PUT',
      headers: session.requiredHeaders,
      body: file,
    })

    // 3. Finalize
    await $fetch(`/api/files/uploads/${session.uploadId}/complete`, {
      method: 'POST',
      body: {},
    })

    await loadItems()
    toast.add({ title: `Uploaded ${file.name}`, color: 'success' })
  }
  catch (err: unknown) {
    toast.add({ title: 'Upload failed', description: errorMessage(err), color: 'error' })
  }
  finally {
    uploading.value = false
    if (fileInput.value) fileInput.value.value = ''
  }
}

// --- Download ---

async function download(file: FileItem) {
  try {
    const { downloadUrl } = await $fetch<{ downloadUrl: string }>(
      `/api/files/files/${file.id}/download-url`,
    )
    window.open(downloadUrl, '_blank')
  }
  catch (err: unknown) {
    toast.add({ title: 'Download failed', description: errorMessage(err), color: 'error' })
  }
}

// --- Delete ---

async function deleteFolder(folder: Folder) {
  deletingId.value = folder.id
  try {
    await $fetch(`/api/files/folders/${folder.id}`, { method: 'DELETE' })
    await loadItems()
    toast.add({ title: `Deleted "${folder.name}"`, color: 'success' })
  }
  catch (err: unknown) {
    toast.add({ title: 'Delete failed', description: errorMessage(err), color: 'error' })
  }
  finally {
    deletingId.value = null
  }
}

async function deleteFile(file: FileItem) {
  deletingId.value = file.id
  try {
    await $fetch(`/api/files/files/${file.id}`, { method: 'DELETE' })
    await loadItems()
    toast.add({ title: `Deleted "${file.filename}"`, color: 'success' })
  }
  catch (err: unknown) {
    toast.add({ title: 'Delete failed', description: errorMessage(err), color: 'error' })
  }
  finally {
    deletingId.value = null
  }
}

// --- Helpers ---

function errorMessage(err: unknown): string {
  const e = err as { data?: { message?: string }; message?: string }
  return e?.data?.message ?? e?.message ?? 'Unknown error'
}

function formatBytes(bytes: string | number): string {
  const n = Number(bytes)
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 ** 2).toFixed(1)} MB`
}

// --- Init ---

onMounted(loadItems)
</script>

<template>
  <div class="max-w-3xl mx-auto">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">
        Files <span class="text-xs font-normal text-gray-400 ml-1">(demo)</span>
      </h1>
      <div class="flex gap-2">
        <UButton
          size="sm"
          variant="outline"
          icon="i-lucide-folder-plus"
          @click="showNewFolder = !showNewFolder"
        >
          New folder
        </UButton>
        <UButton
          size="sm"
          icon="i-lucide-upload"
          :loading="uploading"
          @click="fileInput?.click()"
        >
          Upload
        </UButton>
        <input
          ref="fileInput"
          type="file"
          class="hidden"
          @change="onFileSelected"
        >
      </div>
    </div>

    <!-- New folder form -->
    <UCard v-if="showNewFolder" class="mb-4">
      <form class="flex gap-2" @submit.prevent="createFolder">
        <UInput
          v-model="newFolderName"
          placeholder="Folder name"
          class="flex-1"
          autofocus
        />
        <UButton type="submit" :loading="creatingFolder">
          Create
        </UButton>
        <UButton variant="ghost" @click="showNewFolder = false; newFolderName = ''">
          Cancel
        </UButton>
      </form>
    </UCard>

    <!-- Breadcrumb -->
    <div class="flex items-center gap-1 text-sm mb-4 flex-wrap">
      <button
        class="text-primary-500 hover:underline"
        :class="folderStack.length === 0 ? 'font-semibold text-gray-700 dark:text-gray-200 pointer-events-none' : ''"
        @click="goRoot"
      >
        Root
      </button>
      <template v-for="(folder, i) in folderStack" :key="folder.id">
        <UIcon name="i-lucide-chevron-right" class="text-gray-400 w-3 h-3" />
        <button
          class="hover:underline"
          :class="i === folderStack.length - 1 ? 'font-semibold text-gray-700 dark:text-gray-200 pointer-events-none' : 'text-primary-500'"
          @click="navigateTo(i)"
        >
          {{ folder.name }}
        </button>
      </template>
    </div>

    <!-- Loading -->
    <div v-if="loadingItems" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl" />
    </div>

    <!-- Empty state -->
    <div
      v-else-if="folders.length === 0 && files.length === 0"
      class="text-center text-gray-400 text-sm py-16 border border-dashed rounded-lg"
    >
      This folder is empty. Create a folder or upload a file.
    </div>

    <!-- Items list -->
    <UCard v-else>
      <ul class="divide-y divide-gray-100 dark:divide-gray-800">
        <!-- Folders -->
        <li
          v-for="folder in folders"
          :key="folder.id"
          class="flex items-center gap-3 py-2.5 px-1 group"
        >
          <UIcon name="i-lucide-folder" class="text-yellow-400 w-5 h-5 flex-shrink-0" />
          <button
            class="flex-1 text-left text-sm font-medium hover:text-primary-500 truncate"
            @click="enterFolder(folder)"
          >
            {{ folder.name }}
          </button>
          <UButton
            size="xs"
            variant="ghost"
            color="error"
            icon="i-lucide-trash-2"
            :loading="deletingId === folder.id"
            class="opacity-0 group-hover:opacity-100 transition-opacity"
            @click="deleteFolder(folder)"
          />
        </li>

        <!-- Files -->
        <li
          v-for="file in files"
          :key="file.id"
          class="flex items-center gap-3 py-2.5 px-1 group"
        >
          <UIcon name="i-lucide-file" class="text-gray-400 w-5 h-5 flex-shrink-0" />
          <span class="flex-1 text-sm truncate">{{ file.filename }}</span>
          <span class="text-xs text-gray-400 flex-shrink-0">{{ formatBytes(file.sizeBytes) }}</span>
          <UButton
            size="xs"
            variant="ghost"
            icon="i-lucide-download"
            class="opacity-0 group-hover:opacity-100 transition-opacity"
            @click="download(file)"
          />
          <UButton
            size="xs"
            variant="ghost"
            color="error"
            icon="i-lucide-trash-2"
            :loading="deletingId === file.id"
            class="opacity-0 group-hover:opacity-100 transition-opacity"
            @click="deleteFile(file)"
          />
        </li>
      </ul>
    </UCard>
  </div>
</template>
