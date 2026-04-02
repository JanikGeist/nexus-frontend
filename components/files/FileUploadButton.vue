<script setup lang="ts">
defineProps<{
  loading: boolean
}>()

const emit = defineEmits<{
  upload: [file: File]
}>()

const fileInput = ref<HTMLInputElement | null>(null)

function onFileSelected(event: Event) {
  const files = (event.target as HTMLInputElement).files
  if (!files || files.length === 0) return
  for (const file of files) emit('upload', file)
  if (fileInput.value) fileInput.value.value = ''
}
</script>

<template>
  <UButton
    size="sm"
    icon="i-lucide-upload"
    :loading="loading"
    @click="fileInput?.click()"
  >
    Upload
  </UButton>
  <input
    ref="fileInput"
    type="file"
    class="hidden"
    multiple
    @change="onFileSelected"
  >
</template>
