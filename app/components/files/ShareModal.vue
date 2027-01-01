<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import { createShare, createLink } from "~/composables/useSharing";

const props = defineProps<{
  open: boolean;
  resourceType: "file" | "folder";
  resourceId: string;
  resourceName: string;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
}>();

const toast = useToast();

// ── Tabs ──────────────────────────────────────────────────────────────────────

const activeTab = ref("people");

const tabItems = [
  { label: "People", value: "people", icon: "i-lucide-users" },
  { label: "Link", value: "link", icon: "i-lucide-link" },
];

// ── Shares (People tab) ───────────────────────────────────────────────────────

const usernameInput = ref("");
const newPerms = ref({ write: false, delete: false, modify: false });
const newExpiry = ref("");
const newMessage = ref("");
const sharing = ref(false);
const newNotify = ref({
  notifyOnUpload: false,
  notifyOnDelete: true,
  notifyOnModify: false,
});
const newNotifyChannels = ref<string[]>([]);
const newNotifyRateLimitInputs = ref<
  Record<string, { count: string; period: "hour" | "day" }>
>({});

const notifyActive = computed(
  () =>
    newNotify.value.notifyOnUpload ||
    newNotify.value.notifyOnDelete ||
    newNotify.value.notifyOnModify,
);

const periodOptions = [
  { label: "per hour", value: "hour" as const },
  { label: "per day", value: "day" as const },
];

function toMinutes(count: string, period: "hour" | "day"): number | null {
  const n = parseInt(count);
  if (isNaN(n) || n <= 0) return null;
  return Math.max(1, Math.round((period === "hour" ? 60 : 1440) / n));
}

function rateLimitsFromInputs(
  inputs: Record<string, { count: string; period: "hour" | "day" }>,
): Record<string, number | null> {
  return Object.fromEntries(
    Object.entries(inputs).map(([ch, { count, period }]) => [
      ch,
      toMinutes(count, period),
    ]),
  );
}

const { data: channelOptions } = await useAsyncData(
  "notification-channels",
  () =>
    $fetch<{ channel: string; label: string }[]>("/api/notifications/channels"),
  { default: () => [] },
);

async function addShare() {
  const username = usernameInput.value.trim();
  if (!username) return;
  sharing.value = true;
  try {
    await createShare(
      props.resourceType,
      props.resourceId,
      username,
      newPerms.value,
      newExpiry.value || null,
      {
        ...newNotify.value,
        notifyChannels: newNotifyChannels.value,
        notifyRateLimits: rateLimitsFromInputs(newNotifyRateLimitInputs.value),
      },
      newMessage.value.trim() || null,
    );
    toast.add({ title: `Shared with ${username}`, color: "success" });
    usernameInput.value = "";
    newPerms.value = { write: false, delete: false, modify: false };
    newExpiry.value = "";
    newMessage.value = "";
    newNotify.value = {
      notifyOnUpload: false,
      notifyOnDelete: true,
      notifyOnModify: false,
    };
    newNotifyChannels.value = [];
    newNotifyRateLimitInputs.value = {};
  } catch (err: unknown) {
    toast.add({
      title: "Share failed",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    sharing.value = false;
  }
}

// ── Links (Link tab) ──────────────────────────────────────────────────────────

const linkPerms = ref({ write: false, delete: false, modify: false });
const linkExpiry = ref("");
const linkMessage = ref("");
const linkNotify = ref({
  notifyOnUpload: false,
  notifyOnDelete: true,
  notifyOnModify: false,
});
const linkNotifyChannels = ref<string[]>([]);
const linkNotifyRateLimitInputs = ref<
  Record<string, { count: string; period: "hour" | "day" }>
>({});
const linkNotifyActive = computed(
  () =>
    linkNotify.value.notifyOnUpload ||
    linkNotify.value.notifyOnDelete ||
    linkNotify.value.notifyOnModify,
);
const creating = ref(false);
const generatedUrl = ref<string | null>(null);
const showUrl = ref(false);
const qrSvg = ref("");
const shareMessage = ref("");
const canNativeShare = import.meta.client && !!navigator.share;

async function handleCreateLink() {
  creating.value = true;
  try {
    const newLink = await createLink(
      props.resourceType,
      props.resourceId,
      linkPerms.value,
      linkExpiry.value || null,
      {
        ...linkNotify.value,
        notifyChannels: linkNotifyChannels.value,
        notifyRateLimits: rateLimitsFromInputs(linkNotifyRateLimitInputs.value),
      },
      linkMessage.value.trim() || null,
    );
    linkPerms.value = { write: false, delete: false, modify: false };
    linkExpiry.value = "";
    linkMessage.value = "";
    linkNotify.value = {
      notifyOnUpload: false,
      notifyOnDelete: true,
      notifyOnModify: false,
    };
    linkNotifyChannels.value = [];
    linkNotifyRateLimitInputs.value = {};
    const base = import.meta.client ? window.location.origin : "";
    const url = `${base}/share/${newLink.token}`;
    generatedUrl.value = url;
    showUrl.value = false;
    // Loaded on first use: the QR encoder is only needed once a link exists.
    const { renderSVG } = await import("uqr");
    qrSvg.value = renderSVG(url, { ecc: "M", border: 2 });
    shareMessage.value = `Check out "${props.resourceName}" on NexusOfConstructs: ${url}`;
    toast.add({ title: "Public link created", color: "success" });
  } catch (err: unknown) {
    toast.add({
      title: "Create failed",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    creating.value = false;
  }
}

function downloadQrPng() {
  if (!qrSvg.value) return;
  const blob = new Blob([qrSvg.value], { type: "image/svg+xml" });
  const svgUrl = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    URL.revokeObjectURL(svgUrl);
    canvas.toBlob((pngBlob) => {
      if (!pngBlob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(pngBlob);
      a.download = "share-qr.png";
      a.click();
      URL.revokeObjectURL(a.href);
    }, "image/png");
  };
  img.src = svgUrl;
}

async function copyUrl(url: string) {
  await navigator.clipboard.writeText(url);
  toast.add({ title: "Link copied", color: "success" });
}

function nativeShare(url: string) {
  navigator
    .share({
      title: props.resourceName,
      text: shareMessage.value,
      url,
    })
    .catch(() => {});
}

// ── Lifecycle ─────────────────────────────────────────────────────────────────

watch(
  () => props.open,
  (open) => {
    if (open) {
      activeTab.value = "people";
      usernameInput.value = "";
      newPerms.value = { write: false, delete: false, modify: false };
      newExpiry.value = "";
      newMessage.value = "";
      linkPerms.value = { write: false, delete: false, modify: false };
      linkExpiry.value = "";
      linkMessage.value = "";
      linkNotify.value = {
        notifyOnUpload: false,
        notifyOnDelete: true,
        notifyOnModify: false,
      };
      linkNotifyChannels.value = [];
      linkNotifyRateLimitInputs.value = {};
      generatedUrl.value = null;
      showUrl.value = false;
      qrSvg.value = "";
      shareMessage.value = "";
      newNotify.value = {
        notifyOnUpload: false,
        notifyOnDelete: true,
        notifyOnModify: false,
      };
      newNotifyChannels.value = [];
      newNotifyRateLimitInputs.value = {};
    }
  },
  // The modal is mounted on its first open (lazy chunk), already open.
  { immediate: true },
);
</script>

<template>
  <UModal
    :open="open"
    :title="`Share '${resourceName}'`"
    :ui="{ content: 'sm:max-w-lg' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <!-- Tabs -->
      <UTabs
        v-model="activeTab"
        :items="tabItems"
        :content="false"
        class="mb-4"
      />

      <!-- ── People Tab ── -->
      <div v-if="activeTab === 'people'" class="space-y-4">
        <p class="text-xs text-gray-500 dark:text-gray-400">
          Enter the exact username of the person you want to share with.
        </p>
        <div class="flex gap-2">
          <UInput
            v-model="usernameInput"
            placeholder="Username"
            class="flex-1"
            :disabled="sharing"
            @keydown.enter="addShare"
          />
          <UButton
            :loading="sharing"
            :disabled="!usernameInput.trim()"
            @click="addShare"
          >
            Share
          </UButton>
        </div>
        <div class="flex flex-wrap gap-4 text-sm">
          <UCheckbox :model-value="true" label="Read" disabled />
          <UCheckbox v-model="newPerms.write" label="Write" />
          <UCheckbox v-model="newPerms.modify" label="Modify" />
          <UCheckbox v-model="newPerms.delete" label="Delete" />
        </div>
        <div>
          <label class="block text-xs text-gray-500 mb-1"
            >Expiry (optional)</label
          >
          <UInput v-model="newExpiry" type="datetime-local" size="sm" />
        </div>
        <div>
          <label class="block text-xs text-gray-500 mb-1"
            >Message (optional)</label
          >
          <RichTextEditor v-model="newMessage" />
        </div>
        <div
          class="pt-2 border-t border-gray-200 dark:border-gray-700 space-y-2"
        >
          <p class="text-xs font-medium text-gray-600 dark:text-gray-300">
            Notify me when…
          </p>
          <div class="space-y-1 text-sm">
            <UCheckbox
              v-model="newNotify.notifyOnUpload"
              label="Files are uploaded"
            />
            <UCheckbox
              v-model="newNotify.notifyOnDelete"
              label="Files or folders are deleted"
            />
            <UCheckbox
              v-model="newNotify.notifyOnModify"
              label="Files or folders are renamed or moved"
            />
          </div>
          <div v-if="notifyActive" class="space-y-2">
            <p class="text-xs text-gray-500">
              Additional channels (inbox is always included)
            </p>
            <div class="flex flex-wrap gap-3 text-sm">
              <UCheckbox
                v-for="ch in channelOptions"
                :key="ch.channel"
                :model-value="newNotifyChannels.includes(ch.channel)"
                :label="ch.label"
                @update:model-value="
                  (v) => {
                    if (v) {
                      newNotifyChannels.push(ch.channel);
                      if (!newNotifyRateLimitInputs[ch.channel])
                        newNotifyRateLimitInputs[ch.channel] =
                          ch.channel === 'email'
                            ? { count: '1', period: 'day' }
                            : { count: '', period: 'day' };
                    } else {
                      newNotifyChannels.splice(
                        newNotifyChannels.indexOf(ch.channel),
                        1,
                      );
                      delete newNotifyRateLimitInputs[ch.channel];
                    }
                  }
                "
              />
            </div>
            <div v-if="newNotifyChannels.length" class="space-y-1">
              <p class="text-xs text-gray-500">Rate limit per channel</p>
              <div
                v-for="ch in channelOptions.filter((c) =>
                  newNotifyChannels.includes(c.channel),
                )"
                :key="ch.channel"
                class="flex items-center gap-2"
              >
                <span
                  class="w-20 text-xs text-gray-600 dark:text-gray-400 flex-shrink-0"
                  >{{ ch.label }}</span
                >
                <span class="text-xs text-gray-500">Max</span>
                <UInput
                  :model-value="
                    newNotifyRateLimitInputs[ch.channel]?.count ?? ''
                  "
                  type="number"
                  min="1"
                  placeholder="∞"
                  size="sm"
                  class="w-16"
                  @update:model-value="
                    (v) => {
                      newNotifyRateLimitInputs[ch.channel] = {
                        count: String(v),
                        period:
                          newNotifyRateLimitInputs[ch.channel]?.period ?? 'day',
                      };
                    }
                  "
                />
                <USelect
                  :model-value="
                    newNotifyRateLimitInputs[ch.channel]?.period ?? 'day'
                  "
                  :items="periodOptions"
                  size="sm"
                  class="w-28"
                  @update:model-value="
                    (v: 'hour' | 'day') => {
                      newNotifyRateLimitInputs[ch.channel] = {
                        count:
                          newNotifyRateLimitInputs[ch.channel]?.count ?? '',
                        period: v,
                      };
                    }
                  "
                />
              </div>
            </div>
          </div>
        </div>
        <p class="text-xs text-gray-400">
          Manage existing shares under <strong>My Shares</strong>.
        </p>
      </div>

      <!-- ── Link Tab ── -->
      <div v-else class="space-y-4">
        <div class="flex flex-wrap gap-4 text-sm">
          <UCheckbox :model-value="true" label="Read" disabled />
          <UCheckbox v-model="linkPerms.write" label="Write" />
          <UCheckbox v-model="linkPerms.modify" label="Modify" />
          <UCheckbox v-model="linkPerms.delete" label="Delete" />
        </div>
        <div>
          <label class="block text-xs text-gray-500 mb-1"
            >Expiry (optional)</label
          >
          <UInput v-model="linkExpiry" type="datetime-local" size="sm" />
        </div>
        <div>
          <label class="block text-xs text-gray-500 mb-1"
            >Message (optional)</label
          >
          <RichTextEditor v-model="linkMessage" />
        </div>
        <div
          class="pt-2 border-t border-gray-200 dark:border-gray-700 space-y-2"
        >
          <p class="text-xs font-medium text-gray-600 dark:text-gray-300">
            Notify me when…
          </p>
          <div class="space-y-1 text-sm">
            <UCheckbox
              v-model="linkNotify.notifyOnUpload"
              label="Files are uploaded"
            />
            <UCheckbox
              v-model="linkNotify.notifyOnDelete"
              label="Files or folders are deleted"
            />
            <UCheckbox
              v-model="linkNotify.notifyOnModify"
              label="Files or folders are renamed or moved"
            />
          </div>
          <div v-if="linkNotifyActive" class="space-y-2">
            <p class="text-xs text-gray-500">
              Additional channels (inbox is always included)
            </p>
            <div class="flex flex-wrap gap-3 text-sm">
              <UCheckbox
                v-for="ch in channelOptions"
                :key="ch.channel"
                :model-value="linkNotifyChannels.includes(ch.channel)"
                :label="ch.label"
                @update:model-value="
                  (v) => {
                    if (v) {
                      linkNotifyChannels.push(ch.channel);
                      if (!linkNotifyRateLimitInputs[ch.channel])
                        linkNotifyRateLimitInputs[ch.channel] =
                          ch.channel === 'email'
                            ? { count: '1', period: 'day' }
                            : { count: '', period: 'day' };
                    } else {
                      linkNotifyChannels.splice(
                        linkNotifyChannels.indexOf(ch.channel),
                        1,
                      );
                      delete linkNotifyRateLimitInputs[ch.channel];
                    }
                  }
                "
              />
            </div>
            <div v-if="linkNotifyChannels.length" class="space-y-1">
              <p class="text-xs text-gray-500">Rate limit per channel</p>
              <div
                v-for="ch in channelOptions.filter((c) =>
                  linkNotifyChannels.includes(c.channel),
                )"
                :key="ch.channel"
                class="flex items-center gap-2"
              >
                <span
                  class="w-20 text-xs text-gray-600 dark:text-gray-400 flex-shrink-0"
                  >{{ ch.label }}</span
                >
                <span class="text-xs text-gray-500">Max</span>
                <UInput
                  :model-value="
                    linkNotifyRateLimitInputs[ch.channel]?.count ?? ''
                  "
                  type="number"
                  min="1"
                  placeholder="∞"
                  size="sm"
                  class="w-16"
                  @update:model-value="
                    (v) => {
                      linkNotifyRateLimitInputs[ch.channel] = {
                        count: String(v),
                        period:
                          linkNotifyRateLimitInputs[ch.channel]?.period ??
                          'day',
                      };
                    }
                  "
                />
                <USelect
                  :model-value="
                    linkNotifyRateLimitInputs[ch.channel]?.period ?? 'day'
                  "
                  :items="periodOptions"
                  size="sm"
                  class="w-28"
                  @update:model-value="
                    (v: 'hour' | 'day') => {
                      linkNotifyRateLimitInputs[ch.channel] = {
                        count:
                          linkNotifyRateLimitInputs[ch.channel]?.count ?? '',
                        period: v,
                      };
                    }
                  "
                />
              </div>
            </div>
          </div>
        </div>
        <UButton
          size="sm"
          :loading="creating"
          icon="i-lucide-link"
          @click="handleCreateLink"
        >
          Generate link
        </UButton>

        <!-- QR panel (shown by default after link creation) -->
        <div
          v-if="qrSvg"
          class="flex flex-col items-center gap-3 p-4 rounded border border-gray-200 dark:border-gray-700"
        >
          <!-- eslint-disable-next-line vue/no-v-html -- qrSvg is generated by uqr, not user input -->
          <div class="w-48 h-48 bg-white p-1 rounded" v-html="qrSvg" />
          <UTextarea
            v-if="canNativeShare"
            v-model="shareMessage"
            class="w-full text-xs"
            :rows="3"
            placeholder="Message"
          />
          <div class="flex gap-2">
            <UButton
              v-if="canNativeShare"
              size="xs"
              variant="outline"
              icon="i-lucide-send"
              @click="nativeShare(generatedUrl!)"
            >
              Share
            </UButton>
            <UButton
              size="xs"
              variant="outline"
              icon="i-lucide-download"
              @click="downloadQrPng"
            >
              Download PNG
            </UButton>
          </div>
        </div>

        <!-- Show/hide link toggle -->
        <UButton
          v-if="generatedUrl"
          size="sm"
          variant="ghost"
          :icon="showUrl ? 'i-lucide-eye-off' : 'i-lucide-eye'"
          @click="showUrl = !showUrl"
        >
          {{ showUrl ? "Hide link" : "Show link" }}
        </UButton>

        <!-- URL display (hidden by default) -->
        <div
          v-if="showUrl && generatedUrl"
          class="flex items-center gap-2 rounded bg-gray-100 dark:bg-gray-800 px-3 py-2 text-xs font-mono break-all"
        >
          <span class="flex-1 select-all">{{ generatedUrl }}</span>
          <UButton
            size="xs"
            variant="ghost"
            icon="i-lucide-copy"
            aria-label="Copy link"
            @click="copyUrl(generatedUrl!)"
          />
        </div>

        <p class="text-xs text-gray-400">
          Manage existing links under <strong>My Shares</strong>.
        </p>
      </div>
    </template>
  </UModal>
</template>
