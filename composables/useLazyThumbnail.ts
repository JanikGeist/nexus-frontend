import { ref, watch, onBeforeUnmount } from "vue";
import type { Ref } from "vue";

export function useLazyThumbnail(
  fileId: Ref<string>,
  // Whether this item has a server-side thumbnail (images and videos do).
  enabled: Ref<boolean>,
  fetcher: (id: string) => Promise<string>,
) {
  const el = ref<HTMLElement | null>(null);
  const thumbnailUrl = ref<string | null>(null);
  const loading = ref(false);

  let observer: IntersectionObserver | null = null;

  function observe() {
    if (!el.value || !enabled.value) return;
    if (typeof IntersectionObserver === "undefined") return;

    observer = new IntersectionObserver(
      async (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting) return;
        observer?.disconnect();
        observer = null;
        if (thumbnailUrl.value) return;

        loading.value = true;
        try {
          thumbnailUrl.value = await fetcher(fileId.value);
        } catch {
          // silently fall back to icon — thumbnail is best-effort
        } finally {
          loading.value = false;
        }
      },
      { threshold: 0.1 },
    );

    observer.observe(el.value);
  }

  // Re-observe when the element ref is assigned (vue sets it after mount)
  watch(el, (newEl) => {
    observer?.disconnect();
    observer = null;
    thumbnailUrl.value = null;
    if (newEl && enabled.value) observe();
  });

  // Re-observe if the file changes (e.g. list is refreshed)
  watch(fileId, () => {
    observer?.disconnect();
    observer = null;
    thumbnailUrl.value = null;
    if (el.value && enabled.value) observe();
  });

  onBeforeUnmount(() => {
    observer?.disconnect();
    observer = null;
  });

  return { el, thumbnailUrl, loading };
}
