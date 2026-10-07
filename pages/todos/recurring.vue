<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { RecurringTodo } from "~/composables/useTodos";

const { fetchRecurring, deleteRecurring, ensureLabels } = useTodos();
const toast = useToast();

const templates = ref<RecurringTodo[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);

const modalOpen = ref(false);
const editing = ref<RecurringTodo | null>(null);
const deletingId = ref<string | null>(null);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    templates.value = await fetchRecurring();
  } catch (err: unknown) {
    error.value = apiErrorMessage(err);
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  await ensureLabels();
  await load();
});

function openCreate() {
  editing.value = null;
  modalOpen.value = true;
}
function openEdit(t: RecurringTodo) {
  editing.value = t;
  modalOpen.value = true;
}

async function remove(t: RecurringTodo, purgeFuture: boolean) {
  try {
    await deleteRecurring(t.id, purgeFuture);
    deletingId.value = null;
    await load();
    toast.add({ title: "Template deleted", color: "success" });
  } catch (err: unknown) {
    toast.add({
      title: "Could not delete",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-2">
        <UButton
          variant="ghost"
          size="sm"
          icon="i-lucide-arrow-left"
          to="/todos"
        />
        <h1 class="text-2xl font-bold">Recurring todos</h1>
      </div>
      <UButton icon="i-lucide-plus" size="sm" @click="openCreate"
        >New template</UButton
      >
    </div>

    <div v-if="loading" class="flex justify-center py-16">
      <UIcon
        name="i-lucide-loader-circle"
        class="w-6 h-6 animate-spin text-gray-400"
      />
    </div>
    <div v-else-if="error" class="text-red-500 text-sm py-8 text-center">
      {{ error }}
    </div>
    <div
      v-else-if="templates.length === 0"
      class="text-center text-gray-400 text-sm py-16 border border-dashed rounded-xl dark:border-gray-800"
    >
      <UIcon name="i-lucide-repeat" class="w-8 h-8 mb-2 mx-auto" />
      <p>
        No recurring todos yet. Create a template to auto-generate todos on a
        schedule.
      </p>
    </div>

    <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <UCard
        v-for="t in templates"
        :key="t.id"
        class="todos-glass cursor-pointer hover:ring-1 hover:ring-primary-300 transition"
        @click="openEdit(t)"
      >
        <div class="flex items-start gap-3">
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-1.5">
              <span
                class="w-2 h-2 rounded-full flex-shrink-0"
                :class="
                  t.active ? 'bg-primary-500' : 'bg-gray-300 dark:bg-gray-600'
                "
              />
              <p class="text-sm font-semibold truncate">{{ t.title }}</p>
            </div>
            <p class="text-xs text-gray-500 mt-1 flex items-center gap-1">
              <UIcon name="i-lucide-repeat" class="w-3 h-3" />
              {{ describeSchedule(t) }}
            </p>
            <div class="flex items-center gap-1.5 mt-2 flex-wrap">
              <TodosPriorityBadge :priority="t.priority" size="xs" />
              <TodosLabelChip v-for="l in t.labels" :key="l.id" :label="l" />
              <span
                v-if="!t.active"
                class="text-[10px] uppercase tracking-wide text-gray-400"
                >Paused</span
              >
            </div>
          </div>
          <div class="flex-shrink-0 flex gap-1" @click.stop>
            <UButton
              size="xs"
              variant="ghost"
              icon="i-lucide-pencil"
              @click="openEdit(t)"
            />
            <UButton
              v-if="deletingId !== t.id"
              size="xs"
              variant="ghost"
              color="error"
              icon="i-lucide-trash-2"
              @click="deletingId = t.id"
            />
          </div>
        </div>
        <!-- delete options -->
        <div
          v-if="deletingId === t.id"
          class="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center gap-2"
          @click.stop
        >
          <span class="text-xs text-gray-500">Delete template —</span>
          <UButton
            size="xs"
            color="error"
            variant="soft"
            @click="remove(t, false)"
          >
            keep future todos
          </UButton>
          <UButton size="xs" color="error" @click="remove(t, true)">
            remove future todos
          </UButton>
          <UButton size="xs" variant="ghost" @click="deletingId = null"
            >Cancel</UButton
          >
        </div>
      </UCard>
    </div>

    <TodosRecurringModal
      v-model:open="modalOpen"
      :recurring="editing"
      @saved="load"
    />
  </div>
</template>
