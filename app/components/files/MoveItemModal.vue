<script setup lang="ts">
import type { Folder } from "~/composables/files.types";

const props = defineProps<{
  open: boolean;
  /** ID of the item being moved — excluded from the tree so you can't move into itself */
  excludeId?: string;
  fetchChildren: (parentId: string | null) => Promise<Folder[]>;
}>();

const emit = defineEmits<{
  "update:open": [boolean];
  confirm: [targetFolderId: string | null];
}>();

// Navigation stack: null = root, string = folder id
interface Level {
  id: string;
  name: string;
}
const navStack = ref<Level[]>([]);
const currentFolders = ref<Folder[]>([]);
const loading = ref(false);

// The folder id we'll move into (null = root)
const targetFolderId = computed<string | null>(
  () => navStack.value.at(-1)?.id ?? null,
);
const currentName = computed(() => navStack.value.at(-1)?.name ?? "Root");

async function loadLevel() {
  loading.value = true;
  const folders = await props.fetchChildren(targetFolderId.value);
  currentFolders.value = folders.filter((f) => f.id !== props.excludeId);
  loading.value = false;
}

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    navStack.value = [];
    loadLevel();
  },
);

async function enterFolder(folder: Folder) {
  navStack.value.push({ id: folder.id, name: folder.name });
  await loadLevel();
}

function goBack() {
  navStack.value.pop();
  loadLevel();
}

function confirm() {
  emit("confirm", targetFolderId.value);
  emit("update:open", false);
}
</script>

<template>
  <UModal
    :open="open"
    title="Move to"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <!-- Breadcrumb / back navigation -->
      <div class="flex items-center gap-2 mb-3">
        <UButton
          v-if="navStack.length > 0"
          variant="ghost"
          size="xs"
          icon="i-lucide-arrow-left"
          @click="goBack"
        />
        <div class="flex items-center gap-1.5 text-sm font-medium">
          <UIcon name="i-lucide-folder" class="text-yellow-400 w-4 h-4" />
          {{ currentName }}
        </div>
      </div>

      <!-- Folder list -->
      <div
        class="min-h-32 max-h-72 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg"
      >
        <div v-if="loading" class="flex items-center justify-center h-32">
          <UIcon
            name="i-lucide-loader-circle"
            class="animate-spin text-gray-400"
          />
        </div>
        <ul
          v-else-if="currentFolders.length"
          class="divide-y divide-gray-100 dark:divide-gray-800"
        >
          <li
            v-for="folder in currentFolders"
            :key="folder.id"
            class="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
            @click="enterFolder(folder)"
          >
            <UIcon
              name="i-lucide-folder"
              class="text-yellow-400 w-4 h-4 flex-shrink-0"
            />
            <span class="text-sm truncate flex-1">{{ folder.name }}</span>
            <UIcon
              name="i-lucide-chevron-right"
              class="text-gray-400 w-4 h-4 flex-shrink-0"
            />
          </li>
        </ul>
        <div
          v-else
          class="flex items-center justify-center h-32 text-sm text-gray-400"
        >
          No subfolders
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton variant="ghost" @click="emit('update:open', false)">
          Cancel
        </UButton>
        <UButton @click="confirm"> Move here </UButton>
      </div>
    </template>
  </UModal>
</template>
