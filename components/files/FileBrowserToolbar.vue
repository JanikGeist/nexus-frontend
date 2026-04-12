<script setup lang="ts">
defineProps<{
  view: 'list' | 'grid' | 'gallery'
  readonly: boolean
  uploading: boolean
  canUpload: boolean
}>()

const emit = defineEmits<{
  'view-change': ['list' | 'grid' | 'gallery']
  upload: [file: File]
  'new-folder': [name: string]
}>()

const showNewFolder = ref(false)

function handleNewFolder(name: string) {
  emit('new-folder', name)
  showNewFolder.value = false
}
</script>

<template>
  <div class="mb-4">
    <!-- Action bar -->
    <div class="flex items-center gap-2 flex-wrap">
      <!-- Upload + new folder (hidden in readonly) -->
      <template v-if="!readonly">
        <FilesFileUploadButton
          :loading="uploading"
          @upload="emit('upload', $event)"
        />
        <UButton
          size="sm"
          variant="outline"
          icon="i-lucide-folder-plus"
          @click="showNewFolder = !showNewFolder"
        >
          New folder
        </UButton>
      </template>

      <!-- Spacer -->
      <div class="flex-1" />

      <!-- View toggle -->
      <div class="flex border border-gray-200 dark:border-gray-700 rounded-md overflow-hidden">
        <UButton
          size="sm"
          :variant="view === 'list' ? 'solid' : 'ghost'"
          icon="i-lucide-list"
          class="rounded-none"
          title="List view"
          @click="emit('view-change', 'list')"
        />
        <UButton
          size="sm"
          :variant="view === 'grid' ? 'solid' : 'ghost'"
          icon="i-lucide-layout-grid"
          class="rounded-none"
          title="Grid view"
          @click="emit('view-change', 'grid')"
        />
        <UButton
          size="sm"
          :variant="view === 'gallery' ? 'solid' : 'ghost'"
          icon="i-lucide-images"
          class="rounded-none"
          title="Gallery view"
          @click="emit('view-change', 'gallery')"
        />
      </div>
    </div>

    <!-- New folder inline form -->
    <FilesNewFolderInput
      v-if="showNewFolder"
      :loading="false"
      class="mt-3"
      @create="handleNewFolder"
      @cancel="showNewFolder = false"
    />
  </div>
</template>
