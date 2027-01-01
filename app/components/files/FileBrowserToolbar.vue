<script setup lang="ts">
import { FILE_TYPE_OPTIONS, type FileType } from "~/composables/files.types";

const props = defineProps<{
  view: "list" | "grid" | "gallery";
  fileType: FileType;
  readonly: boolean;
  uploading: boolean;
  canUpload: boolean;
}>();

const emit = defineEmits<{
  "view-change": ["list" | "grid" | "gallery"];
  "file-type-change": [FileType];
  upload: [files: FileList];
  "new-folder": [name: string];
}>();

const showNewFolder = ref(false);

const currentType = computed(
  () =>
    FILE_TYPE_OPTIONS.find((o) => o.value === props.fileType) ??
    FILE_TYPE_OPTIONS[0]!,
);
const typeItems = computed(() => [
  FILE_TYPE_OPTIONS.map((o) => ({
    label: o.label,
    icon: o.icon,
    onSelect: () => emit("file-type-change", o.value),
  })),
]);

function handleNewFolder(name: string) {
  emit("new-folder", name);
  showNewFolder.value = false;
}
</script>

<template>
  <div class="mb-4">
    <!-- Action bar -->
    <div class="flex items-center gap-2 flex-wrap">
      <!-- Upload + new folder (hidden in readonly) -->
      <template v-if="!readonly">
        <FilesFileUploadButton
          :loading="uploading"
          @upload="emit('upload', $event)"
        />
        <UButton
          size="sm"
          variant="outline"
          icon="i-lucide-folder-plus"
          @click="showNewFolder = !showNewFolder"
        >
          New folder
        </UButton>
      </template>

      <!-- Spacer -->
      <div class="flex-1" />

      <!-- Type filter -->
      <UDropdownMenu :items="typeItems">
        <UButton
          size="sm"
          variant="outline"
          :icon="currentType.icon"
          :label="currentType.label"
          trailing-icon="i-lucide-chevron-down"
          title="Filter by type"
        />
      </UDropdownMenu>

      <!-- View toggle -->
      <div
        class="flex border border-gray-200 dark:border-gray-700 rounded-md overflow-hidden"
      >
        <UButton
          size="sm"
          :variant="view === 'list' ? 'solid' : 'ghost'"
          icon="i-lucide-list"
          class="rounded-none"
          title="List view"
          @click="emit('view-change', 'list')"
        />
        <UButton
          size="sm"
          :variant="view === 'grid' ? 'solid' : 'ghost'"
          icon="i-lucide-layout-grid"
          class="rounded-none"
          title="Grid view"
          @click="emit('view-change', 'grid')"
        />
        <UButton
          size="sm"
          :variant="view === 'gallery' ? 'solid' : 'ghost'"
          icon="i-lucide-images"
          class="rounded-none"
          title="Gallery view"
          @click="emit('view-change', 'gallery')"
        />
      </div>
    </div>

    <!-- New folder inline form -->
    <FilesNewFolderInput
      v-if="showNewFolder"
      :loading="false"
      class="mt-3"
      @create="handleNewFolder"
      @cancel="showNewFolder = false"
    />
  </div>
</template>
