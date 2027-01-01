<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Todo } from "~/composables/useTodos";

const props = defineProps<{ refDate: string; reloadSignal: number }>();
const emit = defineEmits<{
  edit: [todo: Todo];
  create: [date: string | null];
  changed: [];
  "update:refDate": [date: string];
  openDay: [date: string];
}>();

const { fetchTodos, updateTodo } = useTodos();
const toast = useToast();

const todos = ref<Todo[]>([]);
const loading = ref(false);
const dropDate = ref<string | null>(null);

const cells = computed(() => monthGridDays(props.refDate));
const monthAnchor = computed(() => startOfMonth(props.refDate));
const weekdayHeader = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const byDay = computed(() => {
  const map: Record<string, Todo[]> = {};
  for (const t of todos.value) {
    if (!t.dueDate) continue;
    const d = toDateStr(t.dueDate);
    (map[d] ??= []).push(t);
  }
  for (const day of Object.values(map))
    day.sort((a, b) => b.priority - a.priority);
  return map;
});

async function load() {
  loading.value = true;
  try {
    todos.value = await fetchTodos({
      from: cells.value[0],
      to: cells.value[41],
    });
  } catch (err: unknown) {
    toast.add({
      title: "Could not load month",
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
          @click="emit('update:refDate', addMonths(refDate, -1))"
        />
        <p class="font-semibold min-w-[9rem] text-center">
          {{ formatMonthYear(refDate) }}
        </p>
        <UButton
          variant="ghost"
          size="sm"
          icon="i-lucide-chevron-right"
          @click="emit('update:refDate', addMonths(refDate, 1))"
        />
      </div>
      <UButton
        variant="ghost"
        size="xs"
        @click="emit('update:refDate', todayStr())"
        >This month</UButton
      >
    </div>

    <div class="grid grid-cols-7 gap-px text-center">
      <div
        v-for="w in weekdayHeader"
        :key="w"
        class="text-[10px] uppercase text-gray-400 pb-1"
      >
        {{ w }}
      </div>
    </div>

    <div class="grid grid-cols-7 gap-1.5">
      <div
        v-for="d in cells"
        :key="d"
        class="group relative rounded-lg border p-1 min-h-[5.5rem] flex flex-col text-left transition-colors"
        :class="[
          sameMonth(d, monthAnchor)
            ? 'border-gray-100 dark:border-gray-800 bg-white/60 dark:bg-gray-900/40'
            : 'border-transparent bg-gray-50/40 dark:bg-gray-900/20 text-gray-400',
          dropDate === d ? 'ring-2 ring-primary-400' : '',
          isToday(d) ? 'outline outline-1 outline-primary-400' : '',
        ]"
        @dragover.prevent="dropDate = d"
        @dragleave="dropDate = null"
        @drop.prevent="reschedule($event, d)"
      >
        <div class="flex items-center justify-between px-0.5">
          <span
            class="text-xs font-medium"
            :class="
              isToday(d)
                ? 'flex items-center justify-center w-5 h-5 rounded-full bg-primary-500 text-white'
                : ''
            "
            >{{ d.slice(8) }}</span
          >
          <button
            class="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-primary-500 transition-opacity"
            @click="emit('create', d)"
          >
            <UIcon name="i-lucide-plus" class="w-3.5 h-3.5" />
          </button>
        </div>
        <div class="flex-1 mt-1 space-y-0.5 overflow-hidden">
          <TodosTodoChip
            v-for="t in (byDay[d] ?? []).slice(0, 3)"
            :key="t.id"
            :todo="t"
            @edit="emit('edit', $event)"
          />
          <button
            v-if="(byDay[d]?.length ?? 0) > 3"
            class="text-[10px] text-gray-400 hover:text-gray-600 pl-1.5"
            @click="emit('openDay', d)"
          >
            +{{ (byDay[d]?.length ?? 0) - 3 }} more
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
