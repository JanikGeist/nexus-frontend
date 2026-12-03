<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Todo } from "~/composables/useTodos";

const props = defineProps<{
  open: boolean;
  todo: Todo | null; // null = create mode
  defaultDate?: string | null; // prefill dueDate when creating from a calendar cell
}>();
const emit = defineEmits<{
  "update:open": [value: boolean];
  saved: [todo: Todo];
  deleted: [id: string];
  manageLabels: [];
}>();

const { createTodo, getTodo, updateTodo, deleteTodo, labels, ensureLabels } =
  useTodos();
const toast = useToast();

const isEdit = computed(() => props.todo !== null);

const title = ref("");
const description = ref("");
// List rows come without the description, so an existing todo's is read in
// the background: "loading" until it arrives, "failed" if it could not be
// read. Until it is "ready" the field is locked and a save leaves the stored
// description alone (sending the empty placeholder would erase it).
const descriptionState = ref<"ready" | "loading" | "failed">("ready");
const dueDate = ref("");
const priority = ref(2);
const selectedLabelIds = ref<string[]>([]);
const saving = ref(false);
const confirmDelete = ref(false);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    ensureLabels();
    confirmDelete.value = false;
    if (props.todo) {
      title.value = props.todo.title;
      // List rows come without the description: read it from the todo itself.
      description.value = props.todo.description ?? "";
      descriptionState.value = "ready";
      if (props.todo.description === undefined) {
        const id = props.todo.id;
        descriptionState.value = "loading";
        getTodo(id)
          .then((full) => {
            if (props.todo?.id === id) {
              description.value = full.description ?? "";
              descriptionState.value = "ready";
            }
          })
          .catch((err: unknown) => {
            if (props.todo?.id === id) descriptionState.value = "failed";
            toast.add({
              title: "Could not load the description",
              description: apiErrorMessage(err),
              color: "error",
            });
          });
      }
      dueDate.value = props.todo.dueDate ? toDateStr(props.todo.dueDate) : "";
      priority.value = props.todo.priority;
      selectedLabelIds.value = props.todo.labels.map((l) => l.id);
    } else {
      title.value = "";
      description.value = "";
      descriptionState.value = "ready";
      dueDate.value = props.defaultDate ?? "";
      priority.value = 2;
      selectedLabelIds.value = [];
    }
  },
);

function toggleLabel(id: string) {
  const i = selectedLabelIds.value.indexOf(id);
  if (i === -1) selectedLabelIds.value.push(id);
  else selectedLabelIds.value.splice(i, 1);
}

async function save() {
  if (!title.value.trim()) {
    toast.add({ title: "Title is required", color: "error" });
    return;
  }
  saving.value = true;
  try {
    let result: Todo;
    if (props.todo) {
      result = await updateTodo(props.todo.id, {
        title: title.value.trim(),
        ...(descriptionState.value === "ready"
          ? { description: description.value.trim() || null }
          : {}),
        dueDate: dueDate.value || null,
        priority: priority.value,
        labelIds: [...selectedLabelIds.value],
      });
    } else {
      result = await createTodo({
        title: title.value.trim(),
        ...(description.value.trim()
          ? { description: description.value.trim() }
          : {}),
        ...(dueDate.value ? { dueDate: dueDate.value } : {}),
        priority: priority.value,
        labelIds: [...selectedLabelIds.value],
      });
    }
    emit("saved", result);
    emit("update:open", false);
    toast.add({
      title: props.todo ? "Todo updated" : "Todo created",
      color: "success",
    });
  } catch (err: unknown) {
    toast.add({
      title: "Could not save todo",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    saving.value = false;
  }
}

async function remove() {
  if (!props.todo) return;
  if (!confirmDelete.value) {
    confirmDelete.value = true;
    return;
  }
  saving.value = true;
  try {
    await deleteTodo(props.todo.id);
    emit("deleted", props.todo.id);
    emit("update:open", false);
    toast.add({ title: "Todo deleted", color: "success" });
  } catch (err: unknown) {
    toast.add({
      title: "Could not delete todo",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <UModal
    :open="open"
    :title="isEdit ? 'Edit todo' : 'New todo'"
    :ui="{ content: 'sm:max-w-lg' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="space-y-4">
        <UFormField label="Title" required>
          <UInput
            v-model="title"
            placeholder="What needs doing?"
            autofocus
            class="w-full"
            @keydown.enter="save"
          />
        </UFormField>

        <UFormField label="Description">
          <UTextarea
            v-model="description"
            :disabled="descriptionState !== 'ready'"
            :rows="3"
            placeholder="Optional details…"
            class="w-full"
          />
        </UFormField>

        <div class="grid grid-cols-2 gap-3">
          <UFormField label="Due date">
            <UInput v-model="dueDate" type="date" class="w-full" />
          </UFormField>
          <UFormField label="Priority">
            <USelect
              v-model="priority"
              :items="PRIORITY_OPTIONS"
              class="w-full"
            />
          </UFormField>
        </div>
        <button
          v-if="dueDate"
          type="button"
          class="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 -mt-2"
          @click="dueDate = ''"
        >
          Clear date (move to backlog)
        </button>

        <UFormField label="Labels">
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              v-for="l in labels"
              :key="l.id"
              type="button"
              class="transition-transform hover:scale-105"
              :class="
                selectedLabelIds.includes(l.id) ? '' : 'opacity-40 grayscale'
              "
              @click="toggleLabel(l.id)"
            >
              <TodosLabelChip :label="l" />
            </button>
            <UButton
              variant="ghost"
              size="xs"
              icon="i-lucide-settings-2"
              @click="emit('manageLabels')"
            >
              {{ labels.length ? "Manage" : "Add labels" }}
            </UButton>
          </div>
        </UFormField>
      </div>

      <div class="flex items-center justify-between gap-2 mt-6">
        <div>
          <template v-if="isEdit">
            <UButton
              v-if="!confirmDelete"
              variant="ghost"
              color="error"
              icon="i-lucide-trash-2"
              :disabled="saving"
              @click="remove"
            >
              Delete
            </UButton>
            <div v-else class="flex items-center gap-1.5">
              <span class="text-xs text-gray-500">Sure?</span>
              <UButton color="error" size="xs" :loading="saving" @click="remove"
                >Delete</UButton
              >
              <UButton variant="ghost" size="xs" @click="confirmDelete = false"
                >Cancel</UButton
              >
            </div>
          </template>
        </div>
        <div class="flex items-center gap-2">
          <UButton
            variant="ghost"
            :disabled="saving"
            @click="emit('update:open', false)"
            >Cancel</UButton
          >
          <UButton
            icon="i-lucide-check"
            :loading="saving"
            :disabled="descriptionState === 'loading'"
            @click="save"
          >
            {{ isEdit ? "Save" : "Create" }}
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
