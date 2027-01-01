<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    open: boolean;
    initial: string | null;
    saving?: boolean;
    title?: string;
  }>(),
  {
    saving: false,
    title: "Share message",
  },
);

const emit = defineEmits<{
  "update:open": [value: boolean];
  save: [html: string];
}>();

const local = ref("");

// Reset the editor content each time the modal is opened.
watch(
  () => props.open,
  (open) => {
    if (open) local.value = props.initial ?? "";
  },
  // The modal is mounted on its first open (lazy chunk), already open.
  { immediate: true },
);
</script>

<template>
  <UModal
    :open="open"
    :title="title"
    :ui="{ content: 'sm:max-w-lg' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="space-y-2">
        <p class="text-xs text-gray-500 dark:text-gray-400">
          Shown to anyone who opens this share. Use the toolbar to format text.
        </p>
        <RichTextEditor v-model="local" />
      </div>
    </template>

    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton
          variant="ghost"
          :disabled="saving"
          @click="emit('update:open', false)"
        >
          Cancel
        </UButton>
        <UButton
          :loading="saving"
          icon="i-lucide-check"
          @click="emit('save', local)"
        >
          Save message
        </UButton>
      </div>
    </template>
  </UModal>
</template>
