<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Todo } from "~/composables/useTodos";

const props = defineProps<{ refDate: string; reloadSignal: number }>();
const emit = defineEmits<{
  edit: [todo: Todo];
  create: [date: string | null];
  changed: [];
  "update:refDate": [date: string];
}>();

const { fetchTodos, updateTodo } = useTodos();
const toast = useToast();

const todos = ref<Todo[]>([]);
const loading = ref(false);
const dropDate = ref<string | null>(null);

const days = computed(() => weekDays(props.refDate));
const rangeLabel = computed(
  () => `${formatShort(days.value[0]!)} – ${formatShort(days.value[6]!)}`,
);

const byDay = computed(() => {
  const map: Record<string, Todo[]> = {};
  for (const d of days.value) map[d] = [];
  for (const t of todos.value) {
    if (!t.dueDate) continue;
    const d = toDateStr(t.dueDate);
    if (map[d]) map[d].push(t);
  }
  for (const day of Object.values(map))
    day.sort((a, b) => b.priority - a.priority);
  return map;
});

async function load() {
  loading.value = true;
  try {
    todos.value = await fetchTodos({ from: days.value[0], to: days.value[6] });
  } catch (err: unknown) {
    toast.add({
      title: "Could not load week",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

watch([() => props.refDate, () => props.reloadSignal], load);
onMounted(load);

async function reschedule(e: DragEvent, date: string) {
  dropDate.value = null;
  const id = e.dataTransfer?.getData("text/plain");
  if (!id) return;
  try {
    await updateTodo(id, { dueDate: date });
    emit("changed");
  } catch (err: unknown) {
    toast.add({
      title: "Could not reschedule",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-1">
        <UButton
          variant="ghost"
          size="sm"
          icon="i-lucide-chevron-left"
          @click="emit('update:refDate', addDays(refDate, -7))"
        />
        <p class="font-semibold min-w-[9rem] text-center">{{ rangeLabel }}</p>
        <UButton
          variant="ghost"
          size="sm"
          icon="i-lucide-chevron-right"
          @click="emit('update:refDate', addDays(refDate, 7))"
        />
      </div>
      <UButton
        variant="ghost"
        size="xs"
        @click="emit('update:refDate', todayStr())"
        >This week</UButton
      >
    </div>

    <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
      <div
        v-for="d in days"
        :key="d"
        class="todos-glass group rounded-xl p-2 min-h-[9rem] flex flex-col transition-colors"
        :class="[
          dropDate === d ? 'ring-2 ring-primary-400' : '',
          isToday(d) ? 'outline outline-1 outline-primary-400' : '',
        ]"
        @dragover.prevent="dropDate = d"
        @dragleave="dropDate = null"
        @drop.prevent="reschedule($event, d)"
      >
        <div class="flex items-center justify-between mb-1.5 px-0.5">
          <div class="flex flex-col leading-none">
            <span class="text-[10px] uppercase text-gray-400">{{
              formatWeekdayShort(d)
            }}</span>
            <span
              class="text-sm font-semibold"
              :class="isToday(d) ? 'text-primary-500' : ''"
              >{{ d.slice(8) }}</span
            >
          </div>
          <button
            class="opacity-0 group-hover:opacity-100 hover:text-primary-500 text-gray-400 transition-opacity"
            @click="emit('create', d)"
          >
            <UIcon name="i-lucide-plus" class="w-3.5 h-3.5" />
          </button>
        </div>
        <div class="flex-1 space-y-0.5 overflow-y-auto">
          <TodosTodoChip
            v-for="t in byDay[d]"
            :key="t.id"
            :todo="t"
            @edit="emit('edit', $event)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
