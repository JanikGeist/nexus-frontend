<script setup lang="ts">
import type { Todo } from "~/composables/useTodos";

const props = defineProps<{ todayTodos: Todo[]; overdueTodos: Todo[] }>();
const emit = defineEmits<{
  edit: [todo: Todo];
  create: [date: string | null];
  changed: [];
}>();

const today = todayStr();

const dueToday = computed(() =>
  props.todayTodos
    .filter((t) => t.status === "OPEN")
    .sort((a, b) => b.priority - a.priority),
);
const completedToday = computed(() =>
  props.todayTodos.filter((t) => t.status === "DONE"),
);
const overdue = computed(() =>
  [...props.overdueTodos].sort(
    (a, b) =>
      b.priority - a.priority ||
      (a.dueDate ?? "").localeCompare(b.dueDate ?? ""),
  ),
);

const donePct = computed(() => {
  const total = dueToday.value.length + completedToday.value.length;
  return total === 0
    ? 100
    : Math.round((completedToday.value.length / total) * 100);
});

const stats = computed(() => [
  {
    label: "Due today",
    value: dueToday.value.length,
    icon: "i-lucide-sun",
    tint: "text-sky-500",
  },
  {
    label: "Overdue",
    value: overdue.value.length,
    icon: "i-lucide-alarm-clock",
    tint: "text-rose-500",
  },
  {
    label: "Done",
    value: `${donePct.value}%`,
    icon: "i-lucide-check-check",
    tint: "text-primary-500",
  },
]);
</script>

<template>
  <div class="space-y-6">
    <!-- stat cards -->
    <div class="grid grid-cols-3 gap-3 sm:gap-4">
      <div
        v-for="s in stats"
        :key="s.label"
        class="todos-glass rounded-2xl p-4 sm:p-5 flex flex-col gap-1"
      >
        <UIcon :name="s.icon" class="w-5 h-5" :class="s.tint" />
        <span
          class="text-3xl sm:text-4xl font-bold tabular-nums leading-none mt-1"
          >{{ s.value }}</span
        >
        <span class="text-xs text-gray-500 dark:text-gray-400">{{
          s.label
        }}</span>
      </div>
    </div>

    <!-- overdue -->
    <section v-if="overdue.length" class="space-y-2">
      <h2
        class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-500"
      >
        <UIcon name="i-lucide-alarm-clock" class="w-3.5 h-3.5" />
        Overdue ({{ overdue.length }})
      </h2>
      <TransitionGroup name="todos-list" tag="div" class="space-y-2">
        <TodosTodoRow
          v-for="t in overdue"
          :key="t.id"
          :todo="t"
          @edit="emit('edit', $event)"
          @updated="emit('changed')"
        />
      </TransitionGroup>
    </section>

    <!-- due today -->
    <section class="space-y-2">
      <div class="flex items-center justify-between">
        <h2
          class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500"
        >
          <UIcon name="i-lucide-sun" class="w-3.5 h-3.5" />
          Due today ({{ dueToday.length }})
        </h2>
        <UButton
          size="xs"
          variant="ghost"
          icon="i-lucide-plus"
          @click="emit('create', today)"
          >Add</UButton
        >
      </div>
      <div
        v-if="dueToday.length === 0"
        class="text-center text-sm text-gray-400 py-8 border border-dashed rounded-xl dark:border-gray-800"
      >
        <UIcon name="i-lucide-party-popper" class="w-6 h-6 mx-auto mb-1.5" />
        Nothing due today. Enjoy the calm.
      </div>
      <TransitionGroup v-else name="todos-list" tag="div" class="space-y-2">
        <TodosTodoRow
          v-for="t in dueToday"
          :key="t.id"
          :todo="t"
          @edit="emit('edit', $event)"
          @updated="emit('changed')"
        />
      </TransitionGroup>
    </section>

    <!-- completed today -->
    <section v-if="completedToday.length" class="space-y-2">
      <h2
        class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400"
      >
        <UIcon name="i-lucide-check-check" class="w-3.5 h-3.5" />
        Completed today ({{ completedToday.length }})
      </h2>
      <div class="space-y-2">
        <TodosTodoRow
          v-for="t in completedToday"
          :key="t.id"
          :todo="t"
          @edit="emit('edit', $event)"
          @updated="emit('changed')"
        />
      </div>
    </section>
  </div>
</template>
