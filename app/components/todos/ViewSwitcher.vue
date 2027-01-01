<script setup lang="ts">
export type TodoView = "today" | "day" | "week" | "month" | "list";

defineProps<{ modelValue: TodoView }>();
defineEmits<{ "update:modelValue": [value: TodoView] }>();

const views: { value: TodoView; label: string; icon: string }[] = [
  { value: "today", label: "Today", icon: "i-lucide-sun" },
  { value: "day", label: "Day", icon: "i-lucide-calendar-days" },
  { value: "week", label: "Week", icon: "i-lucide-calendar-range" },
  { value: "month", label: "Month", icon: "i-lucide-calendar" },
  { value: "list", label: "List", icon: "i-lucide-list" },
];
</script>

<template>
  <div
    class="inline-flex items-center gap-0.5 rounded-full border border-gray-200/70 bg-white/60 p-1 backdrop-blur dark:border-white/10 dark:bg-gray-900/50"
  >
    <button
      v-for="v in views"
      :key="v.value"
      type="button"
      class="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-all"
      :class="
        modelValue === v.value
          ? 'bg-primary-500 text-white shadow-sm'
          : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100'
      "
      @click="$emit('update:modelValue', v.value)"
    >
      <UIcon :name="v.icon" class="w-4 h-4" />
      <span class="hidden sm:inline">{{ v.label }}</span>
    </button>
  </div>
</template>
