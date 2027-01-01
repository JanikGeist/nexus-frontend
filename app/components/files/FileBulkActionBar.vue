<script setup lang="ts">
withDefaults(
  defineProps<{
    selectedCount: number;
    fileCount: number;
    folderCount: number;
    totalCount: number;
    bulkWorking: boolean;
    showShare?: boolean;
    showMove?: boolean;
    showDelete?: boolean;
  }>(),
  {
    showShare: true,
    showMove: true,
    showDelete: true,
  },
);

const emit = defineEmits<{
  delete: [];
  move: [];
  download: [];
  share: [];
  selectAll: [];
  clear: [];
}>();
</script>

<template>
  <div
    class="flex items-center gap-2 px-3 py-2 mb-4 bg-primary-50 dark:bg-primary-900/30 border border-primary-200 dark:border-primary-800 rounded-lg flex-wrap"
  >
    <!-- Count summary -->
    <span
      class="text-sm font-medium text-primary-700 dark:text-primary-300 mr-1"
    >
      {{ selectedCount }} selected
    </span>
    <span class="text-xs text-primary-500 dark:text-primary-400">
      <template v-if="folderCount && fileCount">
        ({{ folderCount }} folder{{ folderCount !== 1 ? "s" : "" }},
        {{ fileCount }} file{{ fileCount !== 1 ? "s" : "" }})
      </template>
      <template v-else-if="folderCount">
        ({{ folderCount }} folder{{ folderCount !== 1 ? "s" : "" }})
      </template>
      <template v-else-if="fileCount">
        ({{ fileCount }} file{{ fileCount !== 1 ? "s" : "" }})
      </template>
    </span>

    <div class="flex items-center gap-1 ml-auto flex-wrap">
      <!-- Select all -->
      <UButton
        v-if="selectedCount < totalCount"
        size="xs"
        variant="ghost"
        class="text-primary-600 dark:text-primary-400"
        @click="emit('selectAll')"
      >
        Select all {{ totalCount }}
      </UButton>

      <div class="w-px h-4 bg-primary-200 dark:bg-primary-700 mx-1" />

      <!-- Download (files only) -->
      <UButton
        v-if="fileCount > 0"
        size="xs"
        variant="ghost"
        icon="i-lucide-download"
        :loading="bulkWorking"
        @click="emit('download')"
      >
        Download
      </UButton>

      <!-- Share (only when exactly one folder is selected) -->
      <UButton
        v-if="showShare && folderCount === 1 && fileCount === 0"
        size="xs"
        variant="ghost"
        icon="i-lucide-share-2"
        :disabled="bulkWorking"
        @click="emit('share')"
      >
        Share
      </UButton>

      <!-- Move -->
      <UButton
        v-if="showMove"
        size="xs"
        variant="ghost"
        icon="i-lucide-folder-input"
        :disabled="bulkWorking"
        @click="emit('move')"
      >
        Move
      </UButton>

      <!-- Delete -->
      <UButton
        v-if="showDelete"
        size="xs"
        variant="ghost"
        color="error"
        icon="i-lucide-trash-2"
        :disabled="bulkWorking"
        @click="emit('delete')"
      >
        Delete
      </UButton>

      <div class="w-px h-4 bg-primary-200 dark:bg-primary-700 mx-1" />

      <!-- Clear -->
      <UButton
        size="xs"
        variant="ghost"
        icon="i-lucide-x"
        title="Clear selection"
        @click="emit('clear')"
      />
    </div>
  </div>
</template>
