<script setup lang="ts">
import type { CommentLinkPreview } from "~/composables/useVacations";

const props = defineProps<{
  link: CommentLinkPreview;
}>();

// The unfurl can find a title but no usable image, and the source can stop
// serving one it did find weeks later. Either way the card keeps its text.
const imageBroken = ref(false);
watch(
  () => props.link.imageUrl,
  () => {
    imageBroken.value = false;
  },
);

const showImage = computed(() => !!props.link.imageUrl && !imageBroken.value);

/** The host, as a last-resort caption for a site with no og:site_name. */
const fallbackSite = computed(() => {
  try {
    return new URL(props.link.url).hostname.replace(/^www\./, "");
  } catch {
    return props.link.url;
  }
});
</script>

<template>
  <!-- PENDING: the comment is already posted and the unfurl is still running,
       so the thread shows that something is coming rather than reflowing when
       it lands. -->
  <div
    v-if="link.status === 'PENDING'"
    class="flex items-center gap-2 rounded-md border border-gray-200 dark:border-gray-800 px-3 py-2 text-xs text-gray-400"
  >
    <UIcon name="i-lucide-loader-circle" class="animate-spin" />
    <span class="truncate">{{ fallbackSite }}</span>
  </div>

  <!-- FAILED renders nothing at all: the URL is still in the comment body as a
       clickable link, and an empty card would only be noise. -->
  <a
    v-else-if="link.status === 'READY'"
    :href="link.url"
    target="_blank"
    rel="noopener noreferrer"
    class="block rounded-lg overflow-hidden border border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700 transition-colors"
  >
    <img
      v-if="showImage"
      :src="link.imageUrl!"
      :alt="link.title ?? fallbackSite"
      loading="lazy"
      class="w-full aspect-video object-cover bg-gray-100 dark:bg-gray-900"
      @error="imageBroken = true"
    />
    <div class="px-3 py-2">
      <p class="text-xs text-gray-400 truncate">
        {{ link.siteName || fallbackSite }}
      </p>
      <p v-if="link.title" class="text-sm font-medium line-clamp-2 break-words">
        {{ link.title }}
      </p>
      <p
        v-if="link.description"
        class="text-xs text-gray-500 line-clamp-2 break-words mt-0.5"
      >
        {{ link.description }}
      </p>
    </div>
  </a>
</template>
