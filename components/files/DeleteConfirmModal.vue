<script setup lang="ts">
defineProps<{
  open: boolean
  title: string
  message: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirm: []
}>()
</script>

<template>
  <UModal
    :open="open"
    :title="title"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <p class="text-sm text-gray-600 dark:text-gray-300">
        {{ message }}
      </p>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton variant="ghost" @click="emit('update:open', false)">
          Cancel
        </UButton>
        <UButton color="error" @click="emit('confirm')">
          Delete
        </UButton>
      </div>
    </template>
  </UModal>
</template>
