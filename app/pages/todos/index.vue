<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Todo } from "~/composables/useTodos";
import type { TodoView } from "~/components/todos/ViewSwitcher.vue";

const { fetchTodos, ensureLabels } = useTodos();
const toast = useToast();

const view = ref<TodoView>("today");
const refDate = ref(todayStr());
const reloadSignal = ref(0);
function bump() {
  reloadSignal.value++;
  loadToday();
}

// ── "Today" data (drives the hero % and the Hub view) ─────────────────────────
const today = todayStr();
const todayTodos = ref<Todo[]>([]);
const overdueTodos = ref<Todo[]>([]);

async function loadToday() {
  try {
    const [t, o] = await Promise.all([
      fetchTodos({ day: today }),
      fetchTodos({ status: "OPEN", to: addDays(today, -1) }),
    ]);
    todayTodos.value = t;
    overdueTodos.value = o;
  } catch (err: unknown) {
    toast.add({
      title: "Could not load today",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

const donePct = computed(() => {
  const open = todayTodos.value.filter((t) => t.status === "OPEN").length;
  const done = todayTodos.value.filter((t) => t.status === "DONE").length;
  const total = open + done;
  return total === 0 ? 100 : Math.round((done / total) * 100);
});

const greeting = computed(() => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
});

// Labels and todos don't depend on each other, so they load side by side.
onMounted(() => Promise.all([ensureLabels(), loadToday()]));

// ── Modal orchestration ───────────────────────────────────────────────────────
const modalOpen = ref(false);
const editingTodo = ref<Todo | null>(null);
const modalDefaultDate = ref<string | null>(null);

function openCreate(date: string | null = null) {
  editingTodo.value = null;
  modalDefaultDate.value = date;
  modalOpen.value = true;
}
function openEdit(todo: Todo) {
  editingTodo.value = todo;
  modalDefaultDate.value = null;
  modalOpen.value = true;
}

const labelManagerOpen = ref(false);

function openDay(date: string) {
  refDate.value = date;
  view.value = "day";
}
</script>

<template>
  <div>
    <!-- hero -->
    <div
      class="app-hero relative overflow-hidden rounded-2xl px-6 py-6 sm:px-8 sm:py-7 mb-6 text-white"
    >
      <div
        class="relative z-10 flex items-center justify-between gap-4 flex-wrap"
      >
        <div>
          <p class="text-sm/relaxed opacity-90">{{ greeting }}</p>
          <h1 class="text-2xl sm:text-3xl font-bold">
            {{ formatFull(today) }}
          </h1>
        </div>
        <div class="flex items-center gap-5">
          <div class="text-right">
            <p class="text-4xl sm:text-5xl font-bold tabular-nums leading-none">
              {{ donePct }}%
            </p>
            <p class="text-xs opacity-90 mt-1">done today</p>
          </div>
          <UButton
            color="neutral"
            variant="solid"
            icon="i-lucide-plus"
            class="!bg-white !text-primary-600 hover:!bg-white/90"
            @click="openCreate(refDate)"
          >
            New todo
          </UButton>
        </div>
      </div>
    </div>

    <!-- toolbar -->
    <div class="flex items-center justify-between gap-3 mb-6 flex-wrap">
      <TodosViewSwitcher v-model="view" />
      <div class="flex items-center gap-1.5">
        <UButton
          variant="ghost"
          size="sm"
          icon="i-lucide-tags"
          @click="labelManagerOpen = true"
        >
          <span class="hidden sm:inline">Labels</span>
        </UButton>
        <UButton
          variant="ghost"
          size="sm"
          icon="i-lucide-repeat"
          to="/todos/recurring"
        >
          <span class="hidden sm:inline">Recurring</span>
        </UButton>
      </div>
    </div>

    <!-- active view -->
    <TodosHubView
      v-if="view === 'today'"
      :today-todos="todayTodos"
      :overdue-todos="overdueTodos"
      @edit="openEdit"
      @create="openCreate"
      @changed="bump"
    />
    <TodosDayView
      v-else-if="view === 'day'"
      v-model:ref-date="refDate"
      :reload-signal="reloadSignal"
      @edit="openEdit"
      @create="openCreate"
      @changed="bump"
    />
    <TodosWeekView
      v-else-if="view === 'week'"
      v-model:ref-date="refDate"
      :reload-signal="reloadSignal"
      @edit="openEdit"
      @create="openCreate"
      @changed="bump"
    />
    <TodosMonthView
      v-else-if="view === 'month'"
      v-model:ref-date="refDate"
      :reload-signal="reloadSignal"
      @edit="openEdit"
      @create="openCreate"
      @changed="bump"
      @open-day="openDay"
    />
    <TodosListView
      v-else
      :reload-signal="reloadSignal"
      @edit="openEdit"
      @create="openCreate"
      @changed="bump"
    />

    <!-- overlays -->
    <TodosTodoModal
      v-model:open="modalOpen"
      :todo="editingTodo"
      :default-date="modalDefaultDate"
      @saved="bump"
      @deleted="bump"
      @manage-labels="labelManagerOpen = true"
    />
    <TodosLabelManager v-model:open="labelManagerOpen" @changed="bump" />
  </div>
</template>
