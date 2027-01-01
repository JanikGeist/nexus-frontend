<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Label } from "~/composables/useTodos";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ "update:open": [value: boolean]; changed: [] }>();

const { labels, fetchLabels, createLabel, updateLabel, deleteLabel } =
  useTodos();
const toast = useToast();

const newName = ref("");
const newColor = ref("#22c55e");
const busy = ref(false);

const editingId = ref<string | null>(null);
const editName = ref("");
const editColor = ref("#22c55e");
const confirmDeleteId = ref<string | null>(null);

watch(
  () => props.open,
  (open) => {
    if (open) {
      fetchLabels();
      editingId.value = null;
      confirmDeleteId.value = null;
    }
  },
);

async function add() {
  if (!newName.value.trim()) return;
  busy.value = true;
  try {
    await createLabel({ name: newName.value.trim(), color: newColor.value });
    await fetchLabels();
    emit("changed");
    newName.value = "";
    newColor.value = "#22c55e";
  } catch (err: unknown) {
    toast.add({
      title: "Could not create label",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

function startEdit(l: Label) {
  editingId.value = l.id;
  editName.value = l.name;
  editColor.value = l.color ?? "#22c55e";
}

async function saveEdit(l: Label) {
  busy.value = true;
  try {
    await updateLabel(l.id, {
      name: editName.value.trim(),
      color: editColor.value,
    });
    await fetchLabels();
    emit("changed");
    editingId.value = null;
  } catch (err: unknown) {
    toast.add({
      title: "Could not update label",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

async function remove(l: Label) {
  busy.value = true;
  try {
    await deleteLabel(l.id);
    await fetchLabels();
    emit("changed");
    confirmDeleteId.value = null;
  } catch (err: unknown) {
    toast.add({
      title: "Could not delete label",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <UModal
    :open="open"
    title="Manage labels"
    :ui="{ content: 'sm:max-w-md' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <!-- create -->
      <div class="flex items-end gap-2">
        <UFormField label="New label" class="flex-1">
          <UInput
            v-model="newName"
            placeholder="e.g. home"
            class="w-full"
            @keydown.enter="add"
          />
        </UFormField>
        <input
          v-model="newColor"
          type="color"
          class="h-8 w-9 cursor-pointer rounded border border-gray-200 dark:border-gray-700 bg-transparent"
          aria-label="Label colour"
        />
        <UButton
          icon="i-lucide-plus"
          :loading="busy"
          :disabled="!newName.trim()"
          @click="add"
          >Add</UButton
        >
      </div>

      <USeparator class="my-4" />

      <!-- list -->
      <div
        v-if="labels.length === 0"
        class="text-center text-sm text-gray-400 py-6"
      >
        No labels yet.
      </div>
      <div v-else class="space-y-1.5 max-h-72 overflow-y-auto">
        <div
          v-for="l in labels"
          :key="l.id"
          class="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-800/60"
        >
          <template v-if="editingId === l.id">
            <input
              v-model="editColor"
              type="color"
              class="h-7 w-8 cursor-pointer rounded border border-gray-200 dark:border-gray-700 bg-transparent flex-shrink-0"
            />
            <UInput
              v-model="editName"
              size="sm"
              class="flex-1"
              @keydown.enter="saveEdit(l)"
            />
            <UButton
              size="xs"
              icon="i-lucide-check"
              :loading="busy"
              @click="saveEdit(l)"
            />
            <UButton
              size="xs"
              variant="ghost"
              icon="i-lucide-x"
              @click="editingId = null"
            />
          </template>
          <template v-else>
            <TodosLabelChip :label="l" />
            <span class="flex-1" />
            <template v-if="confirmDeleteId === l.id">
              <span class="text-xs text-gray-500">Delete?</span>
              <UButton
                size="xs"
                color="error"
                :loading="busy"
                @click="remove(l)"
                >Yes</UButton
              >
              <UButton size="xs" variant="ghost" @click="confirmDeleteId = null"
                >No</UButton
              >
            </template>
            <template v-else>
              <UButton
                size="xs"
                variant="ghost"
                icon="i-lucide-pencil"
                @click="startEdit(l)"
              />
              <UButton
                size="xs"
                variant="ghost"
                color="error"
                icon="i-lucide-trash-2"
                @click="confirmDeleteId = l.id"
              />
            </template>
          </template>
        </div>
      </div>
      <p class="text-[11px] text-gray-400 mt-3">
        Deleting a label removes it from all todos it was applied to.
      </p>
    </template>
  </UModal>
</template>
