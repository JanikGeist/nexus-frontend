<script setup lang="ts">
import type { Label } from "~/composables/useTodos";

const props = defineProps<{ label: Label; removable?: boolean }>();
defineEmits<{ remove: [] }>();

// Tint the chip with the label's hex colour (8-digit hex adds alpha). Falls back
// to a neutral grey when a label has no colour set.
const style = computed(() => {
  const c = props.label.color;
  if (!c) return {};
  return { backgroundColor: `${c}1f`, color: c, borderColor: `${c}55` };
});
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none max-w-[10rem]"
    :class="
      !label.color
        ? 'border-gray-200 bg-gray-100 text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300'
        : ''
    "
    :style="style"
  >
    <span
      class="w-1.5 h-1.5 rounded-full flex-shrink-0"
      :style="label.color ? { backgroundColor: label.color } : {}"
      :class="!label.color ? 'bg-gray-400' : ''"
    />
    <span class="truncate">{{ label.name }}</span>
    <button
      v-if="removable"
      type="button"
      class="flex-shrink-0 opacity-60 hover:opacity-100 transition-opacity"
      @click.stop="$emit('remove')"
    >
      <UIcon name="i-lucide-x" class="w-3 h-3" />
    </button>
  </span>
</template>
