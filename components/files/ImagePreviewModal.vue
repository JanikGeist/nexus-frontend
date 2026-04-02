<script setup lang="ts">
import type { FileItem } from '~/composables/files.types'

const props = defineProps<{
  open: boolean
  file: FileItem | null
  downloadUrlFetcher: (id: string) => Promise<string>
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  download: [file: FileItem]
}>()

const imageUrl = ref<string | null>(null)
const loading = ref(false)

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen && props.file) {
      loading.value = true
      imageUrl.value = null
      try {
        imageUrl.value = await props.downloadUrlFetcher(props.file.id)
      }
      finally {
        loading.value = false
      }
    }
    else {
      imageUrl.value = null
    }
  },
)
</script>

<template>
  <UModal
    :open="open"
    :title="file?.filename ?? ''"
    fullscreen
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="flex items-center justify-center min-h-[60vh]">
        <div v-if="loading" class="flex flex-col items-center gap-3 text-gray-400">
          <UIcon name="i-lucide-loader-circle" class="animate-spin w-8 h-8" />
          <span class="text-sm">Loading preview…</span>
        </div>
        <img
          v-else-if="imageUrl"
          :src="imageUrl"
          :alt="file?.filename"
          class="max-w-full max-h-[75vh] object-contain rounded"
        >
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton
          variant="ghost"
          @click="emit('update:open', false)"
        >
          Close
        </UButton>
        <UButton
          v-if="file"
          icon="i-lucide-download"
          @click="emit('download', file)"
        >
          Download
        </UButton>
      </div>
    </template>
  </UModal>
</template>
