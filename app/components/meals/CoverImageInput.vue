<script setup lang="ts">
// The recipe's cover photo. The image is shrunk in the browser, uploaded into
// the user's own Files (nexus/meals) and referenced by id; nexus-meals checks
// that it's theirs when the recipe is saved. Removing it here only unlinks
// it: the photo stays in Files.
import { apiErrorMessage, responseErrorMessage } from "~/utils/apiError";
import type { CoverDraft } from "~/utils/recipeForm";

const cover = defineModel<CoverDraft | null>({ required: true });

/** What nexus-meals accepts as a cover. */
const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/gif"];
/** Before downscaling; anything larger is almost certainly not a photo. */
const MAX_BYTES = 20 * 1024 * 1024;

const toast = useToast();
const input = ref<HTMLInputElement | null>(null);
const uploading = ref(false);
const dragging = ref(false);

// Previews of files picked in this session; revoked when replaced or unmounted.
const objectUrls: string[] = [];
onBeforeUnmount(() => objectUrls.forEach((u) => URL.revokeObjectURL(u)));

function pick() {
  input.value?.click();
}

function onPicked(event: Event) {
  const el = event.target as HTMLInputElement;
  const file = el.files?.[0];
  el.value = "";
  if (file) upload(file);
}

function onDrop(event: DragEvent) {
  dragging.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) upload(file);
}

async function upload(original: File) {
  if (!original.type.startsWith("image/")) {
    toast.add({ title: "Please choose an image", color: "warning" });
    return;
  }
  if (original.size > MAX_BYTES) {
    toast.add({
      title: "That image is too large",
      description: "Up to 20 MB.",
      color: "warning",
    });
    return;
  }
  uploading.value = true;
  try {
    const file = await downscaleImage(original);
    // A format the browser can't re-encode (HEIC outside Safari) arrives as is.
    if (!ACCEPTED.includes(file.type)) {
      throw new Error("Use a JPEG, PNG, WebP or GIF image.");
    }
    const folderId = await ensureFolderPath(["nexus", "meals"]);
    const qs = new URLSearchParams({ filename: file.name, folderId });
    const res = await fetch(`/api/files/uploads?${qs}`, {
      method: "POST",
      headers: {
        "Content-Type": file.type,
        "Content-Length": String(file.size),
      },
      body: file,
    });
    if (!res.ok) {
      throw new Error(
        await responseErrorMessage(
          res,
          `Upload failed with status ${res.status}`,
        ),
      );
    }
    const uploaded = (await res.json()) as { id: string };
    const previewUrl = URL.createObjectURL(file);
    objectUrls.push(previewUrl);
    cover.value = { fileId: uploaded.id, previewUrl };
  } catch (err: unknown) {
    toast.add({
      title: "Could not upload the photo",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    uploading.value = false;
  }
}

function remove() {
  cover.value = null;
}
</script>

<template>
  <div>
    <input
      ref="input"
      type="file"
      :accept="ACCEPTED.join(',')"
      class="hidden"
      data-cover-input
      @change="onPicked"
    />

    <div
      v-if="cover"
      class="relative overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800 h-48 sm:h-56 bg-gray-100 dark:bg-gray-800"
    >
      <img
        :src="cover.previewUrl"
        alt="Cover photo"
        class="w-full h-full object-cover"
        data-cover-preview
      />
      <div class="absolute top-2 right-2 flex gap-2">
        <UButton
          icon="i-lucide-image-up"
          size="sm"
          color="neutral"
          variant="solid"
          :loading="uploading"
          @click="pick"
        >
          Replace
        </UButton>
        <UButton
          icon="i-lucide-trash-2"
          size="sm"
          color="neutral"
          variant="solid"
          :disabled="uploading"
          @click="remove"
        >
          Remove
        </UButton>
      </div>
    </div>

    <button
      v-else
      type="button"
      class="w-full h-48 sm:h-56 rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-2 text-sm transition-colors"
      :class="
        dragging
          ? 'border-primary-500 bg-primary-50 dark:bg-primary-950 text-primary-600'
          : 'border-gray-300 dark:border-gray-700 text-gray-500 hover:border-primary-400 hover:text-primary-600'
      "
      :disabled="uploading"
      data-cover-drop
      @click="pick"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      <UIcon
        :name="uploading ? 'i-lucide-loader-circle' : 'i-lucide-image-plus'"
        class="w-7 h-7"
        :class="{ 'animate-spin': uploading }"
      />
      <span>{{ uploading ? "Uploading…" : "Add a cover photo" }}</span>
      <span class="text-xs text-gray-400"
        >Click or drop an image. It's also kept in Files → nexus/meals.</span
      >
    </button>
  </div>
</template>
