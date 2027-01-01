<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Todo } from "~/composables/useTodos";

const props = withDefaults(
  defineProps<{ todo: Todo; draggable?: boolean; showDate?: boolean }>(),
  { draggable: false, showDate: true },
);
const emit = defineEmits<{ edit: [todo: Todo]; updated: [todo: Todo] }>();

const { completeTodo, uncompleteTodo } = useTodos();
const toast = useToast();

const meta = computed(() => priorityMeta(props.todo.priority));
const done = ref(props.todo.status === "DONE");
watch(
  () => props.todo.status,
  (s) => (done.value = s === "DONE"),
);

const busy = ref(false);
async function toggle() {
  if (busy.value) return;
  const next = !done.value;
  done.value = next; // optimistic → plays the check animation immediately
  busy.value = true;
  try {
    const fresh = next
      ? await completeTodo(props.todo.id)
      : await uncompleteTodo(props.todo.id);
    emit("updated", fresh);
  } catch (err: unknown) {
    done.value = !next; // revert
    toast.add({
      title: "Could not update todo",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

function onDragStart(e: DragEvent) {
  if (!props.draggable || !e.dataTransfer) return;
  e.dataTransfer.setData("text/plain", props.todo.id);
  e.dataTransfer.effectAllowed = "move";
}

const overdue = computed(
  () =>
    !done.value &&
    props.todo.dueDate != null &&
    isOverdue(toDateStr(props.todo.dueDate)),
);
</script>

<template>
  <div
    :draggable="draggable"
    class="group todos-row relative flex items-center gap-3 rounded-xl border border-gray-100 bg-white/70 dark:border-gray-800 dark:bg-gray-900/50 pl-3 pr-3 py-2.5 transition-all hover:shadow-md hover:-translate-y-px"
    :class="[
      done ? 'opacity-55' : '',
      draggable ? 'cursor-grab active:cursor-grabbing' : '',
    ]"
    @dragstart="onDragStart"
  >
    <!-- priority accent bar -->
    <span
      class="absolute left-0 top-2 bottom-2 w-1 rounded-full"
      :class="meta.bar"
    />

    <!-- completion toggle -->
    <button
      type="button"
      class="todos-check flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors"
      :class="
        done
          ? 'bg-primary-500 border-primary-500 text-white'
          : 'border-gray-300 dark:border-gray-600 hover:border-primary-400 text-transparent'
      "
      :aria-pressed="done"
      :aria-label="done ? 'Mark as not done' : 'Mark as done'"
      @click.stop="toggle"
    >
      <UIcon
        name="i-lucide-check"
        class="w-3 h-3"
        :class="done ? 'todos-check-pop' : ''"
      />
    </button>

    <!-- body (click to edit) -->
    <div class="min-w-0 flex-1 cursor-pointer" @click="emit('edit', todo)">
      <div class="flex items-center gap-1.5">
        <p
          class="text-sm font-medium truncate transition-all"
          :class="
            done
              ? 'line-through text-gray-400'
              : 'text-gray-900 dark:text-gray-100'
          "
        >
          {{ todo.title }}
        </p>
        <UIcon
          v-if="todo.recurringTodoId"
          name="i-lucide-repeat"
          class="w-3 h-3 text-gray-400 flex-shrink-0"
          title="From a recurring template"
        />
      </div>
      <div class="flex items-center gap-1.5 mt-1 flex-wrap">
        <span
          v-if="showDate && todo.dueDate"
          class="text-[11px] font-medium"
          :class="overdue ? 'text-rose-500' : 'text-gray-400'"
        >
          {{ relativeDueLabel(toDateStr(todo.dueDate)) }}
        </span>
        <TodosLabelChip v-for="l in todo.labels" :key="l.id" :label="l" />
      </div>
    </div>

    <TodosPriorityBadge
      :priority="todo.priority"
      size="xs"
      class="flex-shrink-0"
    />
  </div>
</template>
