<script setup lang="ts">
/**
 * Public share page — accessible without login.
 * Resolves the public link token, obtains an access JWT from nexus-sharing,
 * then renders either a shared folder browser or a file info/download panel.
 */
import {
  resolvePublicLink,
  getPublicLinkAccessToken,
} from "~/composables/useSharing";
import type { AccessTokenResponse } from "~/composables/sharing.types";
import { formatBytes } from "~/composables/useFileBrowser";
import { apiErrorMessage } from "~/utils/apiError";

const { user } = useAuth();

definePageMeta({ layout: false });

const route = useRoute();
const token = route.params.token as string;

type Status = "loading" | "ready" | "expired" | "not-found" | "error";

const status = ref<Status>("loading");
const errorDetail = ref("");
const accessData = ref<AccessTokenResponse | null>(null);
const linkMeta = ref<{
  message: string | null;
  expiresAt: string | null;
} | null>(null);

// File metadata if resourceType === 'file'
const fileInfo = ref<{
  filename: string;
  contentType: string;
  sizeBytes: string;
} | null>(null);
const fileDownloading = ref(false);

// Shared folder name for breadcrumb
const sharedFolderName = ref<string | undefined>(undefined);

// Direct content URL for inline video playback. A <video> element can't send
// the access token in a header, so it travels as a `shareToken` query param
// (keeps native range requests / seeking working).
const videoSrc = computed(() => {
  const d = accessData.value;
  if (!d || d.resourceType !== "file") return null;
  if (!fileInfo.value?.contentType.startsWith("video/")) return null;
  return `/api/files/shared/public/files/${d.resourceId}/content?shareToken=${encodeURIComponent(d.accessToken)}`;
});

// Image preview: a plain <img> on the file's thumbnail (the access token
// travels as the `shareToken` query param, as for the video above) instead of
// downloading the original into a blob. The card shows it at most 512 x 256 px.
// A file without a thumbnail (or one that failed to generate) answers 404 and
// the card shows the file icon only.
const previewFailed = ref(false);
const previewSrc = computed(() => {
  const d = accessData.value;
  if (!d || d.resourceType !== "file" || previewFailed.value) return null;
  if (!fileInfo.value?.contentType.startsWith("image/")) return null;
  return `/api/files/shared/public/files/${d.resourceId}/thumbnail?width=512&height=256&shareToken=${encodeURIComponent(d.accessToken)}`;
});

onMounted(async () => {
  try {
    // The link's own details and its access token are independent: ask for
    // both at once, then the file or folder they point at.
    const [meta, access] = await Promise.all([
      resolvePublicLink(token),
      getPublicLinkAccessToken(token),
    ]);
    linkMeta.value = meta;
    accessData.value = access;

    if (accessData.value.resourceType === "file") {
      fileInfo.value = await $fetch(
        `/api/files/shared/public/files/${accessData.value.resourceId}`,
        {
          headers: { "X-Share-Access-Token": accessData.value.accessToken },
        },
      );
    }

    status.value = "ready";

    if (accessData.value.resourceType === "folder") {
      // The breadcrumb's root name fills in once the page is up; it falls back
      // to "Shared Folder" meanwhile.
      const { resourceId, accessToken } = accessData.value;
      $fetch<{ name: string }>(
        `/api/files/shared/public/folders/${resourceId}`,
        {
          headers: { "X-Share-Access-Token": accessToken },
        },
      )
        .then((folder) => {
          sharedFolderName.value = folder.name;
        })
        .catch(() => {
          // non-critical
        });
    }
  } catch (err: unknown) {
    const e = err as { status?: number };
    if (e?.status === 410) {
      status.value = "expired";
    } else if (e?.status === 404) {
      status.value = "not-found";
    } else {
      status.value = "error";
      errorDetail.value = apiErrorMessage(err, "Unknown error");
    }
  }
});

async function downloadFile() {
  if (!accessData.value || !fileInfo.value) return;
  fileDownloading.value = true;
  try {
    const res = await fetch(
      `/api/files/shared/public/files/${accessData.value.resourceId}/content`,
      {
        headers: { "X-Share-Access-Token": accessData.value.accessToken },
      },
    );
    if (!res.ok) throw new Error(`Download failed: ${res.status}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileInfo.value.filename;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err: unknown) {
    const e = err as { message?: string };
    errorDetail.value = e?.message ?? "Download failed";
  } finally {
    fileDownloading.value = false;
  }
}

function mimeIcon(contentType: string): string {
  if (contentType.startsWith("video/")) return "i-lucide-film";
  if (contentType.startsWith("audio/")) return "i-lucide-music";
  if (contentType === "application/pdf") return "i-lucide-file-text";
  if (contentType.includes("zip") || contentType.includes("tar"))
    return "i-lucide-archive";
  if (contentType.includes("spreadsheet") || contentType === "text/csv")
    return "i-lucide-table";
  if (contentType.startsWith("text/")) return "i-lucide-file-code";
  return "i-lucide-file";
}

function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  return new Date(expiresAt) < new Date();
}
</script>

<template>
  <UApp>
    <div class="min-h-screen bg-gray-50 dark:bg-gray-950">
      <!-- Header -->
      <header
        class="border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900"
      >
        <div
          class="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between"
        >
          <NuxtLink to="/" class="text-lg font-bold"> Nexus </NuxtLink>
          <NuxtLink v-if="user" to="/files">
            <UButton variant="ghost" size="sm"> My Files </UButton>
          </NuxtLink>
          <NuxtLink v-else to="/login">
            <UButton variant="ghost" size="sm"> Sign in </UButton>
          </NuxtLink>
        </div>
      </header>

      <main class="max-w-5xl mx-auto px-4 py-10">
        <!-- Loading -->
        <div
          v-if="status === 'loading'"
          class="flex flex-col items-center gap-3 py-24"
        >
          <UIcon
            name="i-lucide-loader-circle"
            class="w-8 h-8 animate-spin text-gray-400"
          />
          <p class="text-sm text-gray-400">Loading shared content…</p>
        </div>

        <!-- Not found -->
        <div v-else-if="status === 'not-found'" class="text-center py-24">
          <UIcon
            name="i-lucide-link-2-off"
            class="w-12 h-12 text-gray-300 mx-auto mb-4"
          />
          <h1 class="text-xl font-semibold mb-2">Link not found</h1>
          <p class="text-sm text-gray-400">
            This share link doesn't exist or has been revoked.
          </p>
        </div>

        <!-- Expired -->
        <div v-else-if="status === 'expired'" class="text-center py-24">
          <UIcon
            name="i-lucide-clock"
            class="w-12 h-12 text-amber-400 mx-auto mb-4"
          />
          <h1 class="text-xl font-semibold mb-2">Link expired</h1>
          <p class="text-sm text-gray-400">
            This share link has expired. Ask the owner to generate a new one.
          </p>
        </div>

        <!-- Error -->
        <div v-else-if="status === 'error'" class="text-center py-24">
          <UIcon
            name="i-lucide-triangle-alert"
            class="w-12 h-12 text-red-400 mx-auto mb-4"
          />
          <h1 class="text-xl font-semibold mb-2">Something went wrong</h1>
          <p class="text-sm text-gray-400">{{ errorDetail }}</p>
        </div>

        <!-- Shared file -->
        <div
          v-else-if="accessData?.resourceType === 'file' && fileInfo"
          class="max-w-lg mx-auto"
        >
          <div class="flex items-center gap-2 mb-3">
            <p
              class="text-xs text-gray-400 uppercase tracking-wide font-medium"
            >
              Shared file
            </p>
            <span
              v-if="linkMeta?.expiresAt && !isExpired(linkMeta.expiresAt)"
              class="flex items-center gap-1 text-xs text-amber-500"
            >
              <UIcon name="i-lucide-clock" class="w-3 h-3" />
              Expires {{ new Date(linkMeta.expiresAt).toLocaleDateString() }}
            </span>
          </div>
          <!-- eslint-disable vue/no-v-html -- sanitized via sanitizeMessageHtml -->
          <div
            v-if="linkMeta?.message"
            class="message-render mb-4 p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 text-sm text-gray-800 dark:text-gray-100"
            v-html="sanitizeMessageHtml(linkMeta.message)"
          />
          <!-- eslint-enable vue/no-v-html -->
          <UCard>
            <template #header>
              <!-- Video player -->
              <div
                v-if="videoSrc"
                class="mb-4 rounded overflow-hidden bg-black"
              >
                <video :src="videoSrc" controls class="max-h-96 w-full" />
              </div>
              <!-- Image preview -->
              <div
                v-else-if="previewSrc"
                class="mb-4 rounded overflow-hidden bg-gray-100 dark:bg-gray-800"
              >
                <img
                  :src="previewSrc"
                  :alt="fileInfo.filename"
                  decoding="async"
                  class="max-h-64 w-full object-contain"
                  @error="previewFailed = true"
                />
              </div>
              <div class="flex items-center gap-4">
                <UIcon
                  :name="mimeIcon(fileInfo.contentType)"
                  class="w-10 h-10 text-gray-400 flex-shrink-0"
                />
                <div class="min-w-0">
                  <p class="font-semibold text-lg truncate">
                    {{ fileInfo.filename }}
                  </p>
                  <p class="text-sm text-gray-400">
                    {{ fileInfo.contentType }}
                    <span class="mx-1">·</span>
                    {{ formatBytes(fileInfo.sizeBytes) }}
                  </p>
                </div>
              </div>
            </template>
            <template #footer>
              <div class="flex justify-end">
                <UButton
                  size="lg"
                  icon="i-lucide-download"
                  :loading="fileDownloading"
                  @click="downloadFile"
                >
                  Download
                </UButton>
              </div>
            </template>
          </UCard>
        </div>

        <!-- Shared folder -->
        <div v-else-if="accessData?.resourceType === 'folder'">
          <div class="flex items-center gap-2 mb-3">
            <p
              class="text-xs text-gray-400 uppercase tracking-wide font-medium"
            >
              Shared folder
            </p>
            <span
              v-if="linkMeta?.expiresAt && !isExpired(linkMeta.expiresAt)"
              class="flex items-center gap-1 text-xs text-amber-500"
            >
              <UIcon name="i-lucide-clock" class="w-3 h-3" />
              Expires {{ new Date(linkMeta.expiresAt).toLocaleDateString() }}
            </span>
          </div>
          <!-- eslint-disable vue/no-v-html -- sanitized via sanitizeMessageHtml -->
          <div
            v-if="linkMeta?.message"
            class="message-render mb-4 p-4 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 text-sm text-gray-800 dark:text-gray-100"
            v-html="sanitizeMessageHtml(linkMeta.message)"
          />
          <!-- eslint-enable vue/no-v-html -->
          <FilesSharedFolderBrowser
            :root-folder-id="accessData.resourceId"
            :access-token="accessData.accessToken"
            mode="public"
            :permissions="accessData.permissions"
            :root-folder-name="sharedFolderName"
            :refresh-access-token="
              () => getPublicLinkAccessToken(token).then((r) => r.accessToken)
            "
          />
        </div>
      </main>
    </div>
  </UApp>
</template>
