<script setup lang="ts">
defineProps<{
  loading: boolean
}>()

const emit = defineEmits<{
  upload: [file: File]
}>()

function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const files = input.files
  if (!files || files.length === 0) return
  for (const file of files) emit('upload', file)
  input.value = ''
}
</script>

<template>
  <!-- Native label opens the picker on all browsers/mobile (no JS .click()) -->
  <label class="contents">
    <input
      type="file"
      class="sr-only"
      multiple
      :disabled="loading"
      @change="onFileSelected"
    >
    <UButton
      as="span"
      size="sm"
      icon="i-lucide-upload"
      :loading="loading"
      class="cursor-pointer"
    >
      Upload
    </UButton>
  </label>
</template>
