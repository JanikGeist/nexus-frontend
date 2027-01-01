<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Todo, TodoQuery } from "~/composables/useTodos";

const props = defineProps<{ reloadSignal: number }>();
const emit = defineEmits<{
  edit: [todo: Todo];
  create: [date: string | null];
  changed: [];
}>();

const { fetchTodos, labels, ensureLabels } = useTodos();
const toast = useToast();

const todos = ref<Todo[]>([]);
const loading = ref(false);

// filters
const status = ref<"ALL" | "OPEN" | "DONE">("ALL");
const priority = ref<number | "ALL">("ALL");
const labelId = ref<string | "ALL">("ALL");
const from = ref("");
const to = ref("");

const statusOptions = [
  { label: "All", value: "ALL" },
  { label: "Open", value: "OPEN" },
  { label: "Done", value: "DONE" },
];
const priorityOptions = computed(() => [
  { label: "Any priority", value: "ALL" as const },
  ...PRIORITY_OPTIONS,
]);
const labelOptions = computed(() => [
  { label: "Any label", value: "ALL" as const },
  ...labels.value.map((l) => ({ label: l.name, value: l.id })),
]);

function preset(kind: "week" | "month" | "year" | "all") {
  const t = todayStr();
  if (kind === "all") {
    from.value = "";
    to.value = "";
  } else if (kind === "week") {
    from.value = startOfWeek(t);
    to.value = endOfWeek(t);
  } else if (kind === "month") {
    from.value = startOfMonth(t);
    to.value = endOfMonth(t);
  } else {
    from.value = `${t.slice(0, 4)}-01-01`;
    to.value = `${t.slice(0, 4)}-12-31`;
  }
}

async function load() {
  loading.value = true;
  try {
    const q: TodoQuery = {};
    if (status.value !== "ALL") q.status = status.value;
    if (priority.value !== "ALL") q.priority = priority.value;
    if (labelId.value !== "ALL") q.labelId = labelId.value;
    if (from.value) q.from = from.value;
    if (to.value) q.to = to.value;
    todos.value = await fetchTodos(q);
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

watch([status, priority, labelId, from, to, () => props.reloadSignal], load);
onMounted(async () => {
  await ensureLabels();
  await load();
});

// group by due date, backlog last
const groups = computed(() => {
  const map = new Map<string, Todo[]>();
  for (const t of todos.value) {
    const key = t.dueDate ? toDateStr(t.dueDate) : "BACKLOG";
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(t);
  }
  const keys = [...map.keys()].sort((a, b) => {
    if (a === "BACKLOG") return 1;
    if (b === "BACKLOG") return -1;
    return a.localeCompare(b);
  });
  return keys.map((k) => ({
    key: k,
    label:
      k === "BACKLOG"
        ? "No date (backlog)"
        : `${formatFull(k)}${isToday(k) ? " · Today" : ""}`,
    todos: map.get(k)!.sort((a, b) => b.priority - a.priority),
  }));
});
</script>

<template>
  <div class="space-y-4">
    <!-- filter bar -->
    <div class="todos-glass rounded-xl p-3 flex flex-wrap items-end gap-3">
      <UFormField label="Status" size="xs">
        <USelect
          v-model="status"
          :items="statusOptions"
          size="sm"
          class="w-28"
        />
      </UFormField>
      <UFormField label="Priority" size="xs">
        <USelect
          v-model="priority"
          :items="priorityOptions"
          size="sm"
          class="w-32"
        />
      </UFormField>
      <UFormField label="Label" size="xs">
        <USelect
          v-model="labelId"
          :items="labelOptions"
          size="sm"
          class="w-32"
        />
      </UFormField>
      <UFormField label="From" size="xs">
        <UInput v-model="from" type="date" size="sm" />
      </UFormField>
      <UFormField label="To" size="xs">
        <UInput v-model="to" type="date" size="sm" />
      </UFormField>
      <div class="flex items-center gap-1 pb-0.5">
        <UButton variant="soft" size="xs" @click="preset('week')">Week</UButton>
        <UButton variant="soft" size="xs" @click="preset('month')"
          >Month</UButton
        >
        <UButton variant="soft" size="xs" @click="preset('year')">Year</UButton>
        <UButton variant="ghost" size="xs" @click="preset('all')">All</UButton>
      </div>
    </div>

    <div v-if="loading && todos.length === 0" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="w-6 h-6 animate-spin text-gray-400"
      />
    </div>

    <div
      v-else-if="todos.length === 0"
      class="text-center text-sm text-gray-400 py-12 border border-dashed rounded-xl dark:border-gray-800"
    >
      <UIcon name="i-lucide-search-x" class="w-6 h-6 mx-auto mb-1.5" />
      No todos match these filters.
    </div>

    <div v-else class="space-y-5">
      <section v-for="g in groups" :key="g.key" class="space-y-2">
        <h2
          class="text-xs font-semibold uppercase tracking-wider text-gray-500"
        >
          {{ g.label }}
        </h2>
        <div class="space-y-2">
          <TodosTodoRow
            v-for="t in g.todos"
            :key="t.id"
            :todo="t"
            :show-date="false"
            @edit="emit('edit', $event)"
            @updated="emit('changed')"
          />
        </div>
      </section>
    </div>
  </div>
</template>
