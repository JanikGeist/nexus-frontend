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
const backlog = ref<Todo[]>([]);
const loading = ref(false);
const showBacklog = ref(false);
const dropActive = ref(false);

const sorted = computed(() =>
  [...todos.value].sort(
    (a, b) =>
      Number(a.status === "DONE") - Number(b.status === "DONE") ||
      b.priority - a.priority,
  ),
);

async function load() {
  loading.value = true;
  try {
    todos.value = await fetchTodos({ day: props.refDate });
    if (showBacklog.value) {
      const open = await fetchTodos({ status: "OPEN" });
      backlog.value = open.filter((t) => t.dueDate === null);
    }
  } catch (err: unknown) {
    toast.add({
      title: "Could not load todos",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

watch([() => props.refDate, () => props.reloadSignal], load);
watch(showBacklog, load);
onMounted(load);

async function reschedule(e: DragEvent, date: string | null) {
  dropActive.value = false;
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

const isToday_ = computed(() => isToday(props.refDate));
</script>

<template>
  <div class="space-y-4">
    <!-- date nav -->
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-1">
        <UButton
          variant="ghost"
          size="sm"
          icon="i-lucide-chevron-left"
          @click="emit('update:refDate', addDays(refDate, -1))"
        />
        <div class="text-center min-w-[11rem]">
          <p class="font-semibold">{{ formatFull(refDate) }}</p>
        </div>
        <UButton
          variant="ghost"
          size="sm"
          icon="i-lucide-chevron-right"
          @click="emit('update:refDate', addDays(refDate, 1))"
        />
      </div>
      <div class="flex items-center gap-2">
        <UButton
          v-if="!isToday_"
          variant="ghost"
          size="xs"
          @click="emit('update:refDate', todayStr())"
          >Today</UButton
        >
        <UButton size="xs" icon="i-lucide-plus" @click="emit('create', refDate)"
          >Add</UButton
        >
      </div>
    </div>

    <div v-if="loading && todos.length === 0" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="w-6 h-6 animate-spin text-gray-400"
      />
    </div>

    <!-- day drop zone -->
    <div
      v-else
      class="rounded-xl transition-colors"
      :class="
        dropActive
          ? 'ring-2 ring-primary-400 bg-primary-50/40 dark:bg-primary-950/20'
          : ''
      "
      @dragover.prevent="dropActive = true"
      @dragleave="dropActive = false"
      @drop.prevent="reschedule($event, refDate)"
    >
      <div
        v-if="sorted.length === 0"
        class="text-center text-sm text-gray-400 py-10 border border-dashed rounded-xl dark:border-gray-800"
      >
        <UIcon
          name="i-lucide-calendar-check-2"
          class="w-6 h-6 mx-auto mb-1.5"
        />
        Nothing scheduled. Drag a todo here or add one.
      </div>
      <TransitionGroup v-else name="todos-list" tag="div" class="space-y-2">
        <TodosTodoRow
          v-for="t in sorted"
          :key="t.id"
          :todo="t"
          draggable
          :show-date="false"
          @edit="emit('edit', $event)"
          @updated="emit('changed')"
        />
      </TransitionGroup>
    </div>

    <!-- backlog -->
    <div>
      <button
        class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
        @click="showBacklog = !showBacklog"
      >
        <UIcon
          :name="
            showBacklog ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'
          "
          class="w-3.5 h-3.5"
        />
        <UIcon name="i-lucide-inbox" class="w-3.5 h-3.5" />
        Backlog (no date)
      </button>
      <div
        v-if="showBacklog"
        class="mt-2 rounded-xl transition-colors"
        @dragover.prevent
        @drop.prevent="reschedule($event, null)"
      >
        <div
          v-if="backlog.length === 0"
          class="text-center text-xs text-gray-400 py-6 border border-dashed rounded-xl dark:border-gray-800"
        >
          Backlog is empty. Drop a todo here to un-schedule it.
        </div>
        <div v-else class="space-y-2">
          <TodosTodoRow
            v-for="t in backlog"
            :key="t.id"
            :todo="t"
            draggable
            :show-date="false"
            @edit="emit('edit', $event)"
            @updated="emit('changed')"
          />
        </div>
      </div>
    </div>
  </div>
</template>
