<script setup lang="ts">
/**
 * Verify-before-upload dialog. Shows the selected files (with image
 * thumbnails) so the user can review and drop any unwanted ones before
 * uploading them all at once.
 */
import { formatBytes } from "~/composables/useFileBrowser";
import type { FileUploadStatus } from "~/composables/files.types";

const props = defineProps<{
  open: boolean;
  files: File[];
  uploading: boolean;
  /** Per-file progress, parallel to `files`, while a batch upload is in flight. */
  statuses?: FileUploadStatus[];
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  confirm: [];
  remove: [index: number];
}>();

// Object URLs for image previews, kept parallel to props.files. Creating the
// URL itself is cheap; the `loading="lazy"` on the <img> below is what keeps
// the browser from decoding all of them up front when a batch has 100+ photos.
const previews = ref<(string | null)[]>([]);

function clearPreviews() {
  for (const url of previews.value) if (url) URL.revokeObjectURL(url);
  previews.value = [];
}

watch(
  () => props.files,
  (files) => {
    clearPreviews();
    previews.value = files.map((f) =>
      f.type.startsWith("image/") ? URL.createObjectURL(f) : null,
    );
  },
  { immediate: true },
);

onUnmounted(clearPreviews);

const totalSize = computed(() =>
  props.files.reduce((sum, f) => sum + f.size, 0),
);

const doneCount = computed(
  () =>
    (props.statuses ?? []).filter((s) => s === "success" || s === "error")
      .length,
);
function statusOf(index: number): FileUploadStatus {
  return props.statuses?.[index] ?? "pending";
}
</script>

<template>
  <UModal
    :open="open"
    :dismissible="!uploading"
    title="Upload files"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-3">
        Review the {{ files.length }} file{{ files.length !== 1 ? "s" : "" }}
        below, then upload.
      </p>
      <ul class="space-y-2 max-h-80 overflow-y-auto">
        <li
          v-for="(file, index) in files"
          :key="`${file.name}-${index}`"
          class="flex items-center gap-3 rounded-md border border-gray-200 dark:border-gray-800 p-2"
        >
          <div
            class="w-12 h-12 flex-shrink-0 rounded overflow-hidden bg-gray-100 dark:bg-gray-800 flex items-center justify-center"
          >
            <img
              v-if="previews[index]"
              :src="previews[index]!"
              :alt="file.name"
              loading="lazy"
              decoding="async"
              class="w-full h-full object-cover"
            />
            <UIcon v-else name="i-lucide-file" class="w-6 h-6 text-gray-400" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-medium truncate">{{ file.name }}</p>
            <p class="text-xs text-gray-400">{{ formatBytes(file.size) }}</p>
          </div>
          <UIcon
            v-if="statusOf(index) === 'uploading'"
            name="i-lucide-loader-circle"
            class="w-4 h-4 flex-shrink-0 animate-spin text-gray-400"
            title="Uploading…"
          />
          <UIcon
            v-else-if="statusOf(index) === 'success'"
            name="i-lucide-check-circle-2"
            class="w-4 h-4 flex-shrink-0 text-success"
            title="Uploaded"
          />
          <UIcon
            v-else-if="statusOf(index) === 'error'"
            name="i-lucide-alert-circle"
            class="w-4 h-4 flex-shrink-0 text-error"
            title="Upload failed"
          />
          <UButton
            v-else
            variant="ghost"
            color="neutral"
            size="sm"
            icon="i-lucide-x"
            :disabled="uploading"
            :title="`Remove ${file.name}`"
            @click="emit('remove', index)"
          />
        </li>
      </ul>
    </template>
    <template #footer>
      <div class="flex items-center justify-between w-full gap-2">
        <span class="text-xs text-gray-400">
          <template v-if="uploading">
            Uploading {{ doneCount }} / {{ files.length }}…
          </template>
          <template v-else>
            {{ files.length }} file{{ files.length !== 1 ? "s" : "" }} ·
            {{ formatBytes(totalSize) }}
          </template>
        </span>
        <div class="flex gap-2">
          <UButton
            variant="ghost"
            :disabled="uploading"
            @click="emit('update:open', false)"
          >
            Cancel
          </UButton>
          <UButton
            icon="i-lucide-upload"
            :loading="uploading"
            :disabled="files.length === 0"
            @click="emit('confirm')"
          >
            Upload {{ files.length }} file{{ files.length !== 1 ? "s" : "" }}
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
