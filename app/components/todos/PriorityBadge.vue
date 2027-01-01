<script setup lang="ts">
const props = withDefaults(
  defineProps<{ priority: number; size?: "xs" | "sm" }>(),
  { size: "sm" },
);

const meta = computed(() => priorityMeta(props.priority));
const sizeClass = computed(() =>
  props.size === "xs"
    ? "text-[10px] px-1.5 py-0.5 gap-0.5"
    : "text-xs px-2 py-0.5 gap-1",
);
</script>

<template>
  <span
    :class="[
      'inline-flex items-center rounded-full font-medium ring-1 ring-inset whitespace-nowrap',
      meta.soft,
      sizeClass,
    ]"
  >
    <UIcon :name="meta.icon" class="w-3 h-3" />
    {{ meta.label }}
  </span>
</template>
