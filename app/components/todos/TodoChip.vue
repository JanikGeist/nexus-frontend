<script setup lang="ts">
import type { Todo } from "~/composables/useTodos";

const props = defineProps<{ todo: Todo }>();
defineEmits<{ edit: [todo: Todo] }>();

const meta = computed(() => priorityMeta(props.todo.priority));
const done = computed(() => props.todo.status === "DONE");

function onDragStart(e: DragEvent) {
  if (!e.dataTransfer) return;
  e.dataTransfer.setData("text/plain", props.todo.id);
  e.dataTransfer.effectAllowed = "move";
}
</script>

<template>
  <button
    type="button"
    draggable="true"
    class="group flex w-full items-center gap-1 rounded-md px-1.5 py-1 text-left text-[11px] leading-tight transition-colors hover:bg-gray-100 dark:hover:bg-gray-800 cursor-grab active:cursor-grabbing"
    :class="done ? 'opacity-50' : ''"
    @dragstart="onDragStart"
    @click.stop="$emit('edit', todo)"
  >
    <span
      class="w-1.5 h-1.5 rounded-full flex-shrink-0"
      :class="done ? 'bg-primary-500' : meta.dot"
    />
    <span
      class="truncate"
      :class="
        done ? 'line-through text-gray-400' : 'text-gray-700 dark:text-gray-200'
      "
    >
      {{ todo.title }}
    </span>
  </button>
</template>
