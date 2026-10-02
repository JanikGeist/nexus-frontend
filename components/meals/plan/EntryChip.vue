<script setup lang="ts">
// One planned item in a cell: a recipe (portions × title, kcal) or a one-off
// (dashed, with its own name). Draggable on desktop when `draggable` is set.
import type { PlanEntry } from '~/composables/meals.types'
import { formatKcal } from '~/utils/mealSlots'

const props = defineProps<{ entry: PlanEntry, draggable?: boolean }>()
const emit = defineEmits<{ edit: [], remove: [] }>()

function onDragStart(e: DragEvent) {
  if (!e.dataTransfer) return
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('text/x-plan-entry', props.entry.id)
}
</script>

<template>
  <div
    class="group flex items-start gap-1 rounded-md border px-2 py-1 text-xs bg-white dark:bg-gray-900"
    :class="[
      entry.kind === 'ONE_OFF' ? 'border-dashed border-gray-300 dark:border-gray-700' : 'border-gray-200 dark:border-gray-800',
      draggable ? 'cursor-grab active:cursor-grabbing' : '',
    ]"
    :draggable="draggable"
    data-entry-chip
    :data-entry-kind="entry.kind"
    @dragstart="onDragStart"
  >
    <button
      type="button"
      class="flex-1 min-w-0 text-left"
      :aria-label="`Edit ${entry.title}`"
      @click="emit('edit')"
    >
      <span class="flex items-center gap-1 font-medium leading-snug">
        <UIcon v-if="entry.kind === 'ONE_OFF'" name="i-lucide-sticky-note" class="w-3 h-3 shrink-0 text-gray-400" />
        <span class="line-clamp-2 break-words">
          <span v-if="entry.portions && entry.portions > 1" class="text-gray-500">{{ entry.portions }}× </span>{{ entry.title }}
        </span>
      </span>
      <span class="block text-gray-500 tabular-nums">{{ formatKcal(entry.kcal) }} kcal</span>
    </button>
    <button
      type="button"
      class="shrink-0 rounded p-0.5 text-gray-400 hover:text-red-500 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
      :aria-label="`Remove ${entry.title}`"
      @click="emit('remove')"
    >
      <UIcon name="i-lucide-x" class="w-3.5 h-3.5" />
    </button>
  </div>
</template>
