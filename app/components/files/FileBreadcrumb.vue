<script setup lang="ts">
import type { FolderStackEntry } from "~/composables/files.types";

defineProps<{
  stack: FolderStackEntry[];
  rootLabel?: string;
}>();

const emit = defineEmits<{
  navigate: [index: number];
  root: [];
  dropMove: [
    sourceId: string,
    sourceType: "file" | "folder",
    targetFolderId: string | null,
  ];
}>();

// Track which breadcrumb entry is being dragged over ('root' | folder.id | null)
const dragOverId = ref<string | null>(null);

function onDragEnter(e: DragEvent, id: string) {
  if (!e.dataTransfer?.types.includes("application/x-nexus-item")) return;
  e.preventDefault();
  dragOverId.value = id;
}

function onDragLeave(id: string) {
  if (dragOverId.value === id) dragOverId.value = null;
}

function onDragOver(e: DragEvent) {
  if (!e.dataTransfer?.types.includes("application/x-nexus-item")) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
}

function onDrop(e: DragEvent, targetFolderId: string | null) {
  e.preventDefault();
  dragOverId.value = null;
  const raw = e.dataTransfer?.getData("application/x-nexus-item");
  if (!raw) return;
  const { id, type } = JSON.parse(raw) as {
    id: string;
    type: "file" | "folder";
  };
  emit("dropMove", id, type, targetFolderId);
}
</script>

<template>
  <div class="flex items-center gap-1 text-sm mb-4 flex-wrap min-h-[1.5rem]">
    <button
      class="px-1 rounded transition-colors"
      :class="[
        stack.length === 0
          ? 'font-semibold text-gray-700 dark:text-gray-200 pointer-events-none'
          : 'text-primary-500 hover:underline',
        dragOverId === 'root'
          ? 'ring-2 ring-primary-500 bg-primary-50 dark:bg-primary-900/30'
          : '',
      ]"
      @click="emit('root')"
      @dragenter="onDragEnter($event, 'root')"
      @dragleave="onDragLeave('root')"
      @dragover="onDragOver"
      @drop="onDrop($event, null)"
    >
      {{ rootLabel ?? "Root" }}
    </button>

    <template v-for="(folder, i) in stack" :key="folder.id">
      <UIcon
        name="i-lucide-chevron-right"
        class="text-gray-400 w-3 h-3 flex-shrink-0"
      />
      <button
        class="px-1 rounded truncate max-w-[160px] transition-colors"
        :class="[
          i === stack.length - 1
            ? 'font-semibold text-gray-700 dark:text-gray-200 pointer-events-none'
            : 'text-primary-500 hover:underline',
          dragOverId === folder.id
            ? 'ring-2 ring-primary-500 bg-primary-50 dark:bg-primary-900/30'
            : '',
        ]"
        :title="folder.name"
        @click="emit('navigate', i)"
        @dragenter="
          i < stack.length - 1 ? onDragEnter($event, folder.id) : undefined
        "
        @dragleave="i < stack.length - 1 ? onDragLeave(folder.id) : undefined"
        @dragover="i < stack.length - 1 ? onDragOver($event) : undefined"
        @drop="i < stack.length - 1 ? onDrop($event, folder.id) : undefined"
      >
        {{ folder.name }}
      </button>
    </template>
  </div>
</template>
