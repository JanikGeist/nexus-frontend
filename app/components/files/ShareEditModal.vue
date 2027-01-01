<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Share } from "~/composables/sharing.types";
import { updateShare } from "~/composables/useSharing";

const props = defineProps<{
  open: boolean;
  share: Share | null;
  channelOptions: { channel: string; label: string }[];
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  updated: [share: Share];
}>();

const toast = useToast();

// ── Local form state ──────────────────────────────────────────────────────────

interface LocalState {
  permWrite: boolean;
  permModify: boolean;
  permDelete: boolean;
  notifyOnUpload: boolean;
  notifyOnDelete: boolean;
  notifyOnModify: boolean;
  notifyChannels: string[];
  expiresAt: string;
  message: string;
}

const local = ref<LocalState | null>(null);

const periodOptions = [
  { label: "per hour", value: "hour" as const },
  { label: "per day", value: "day" as const },
];

const rateLimitInputs = ref<
  Record<string, { count: string; period: "hour" | "day" }>
>({});

function fromMinutes(minutes: number | null | undefined): {
  count: string;
  period: "hour" | "day";
} {
  if (!minutes) return { count: "", period: "day" };
  if (minutes <= 60 && 60 % minutes === 0)
    return { count: String(60 / minutes), period: "hour" };
  return { count: String(Math.round(1440 / minutes)), period: "day" };
}

function toMinutes(count: string, period: "hour" | "day"): number | null {
  const n = parseInt(count);
  if (isNaN(n) || n <= 0) return null;
  return Math.max(1, Math.round((period === "hour" ? 60 : 1440) / n));
}

function currentRateLimits(): Record<string, number | null> {
  return Object.fromEntries(
    Object.entries(rateLimitInputs.value).map(([ch, { count, period }]) => [
      ch,
      toMinutes(count, period),
    ]),
  );
}

watch(
  () => props.share,
  (share) => {
    if (!share) return;
    local.value = {
      permWrite: share.permWrite,
      permModify: share.permModify,
      permDelete: share.permDelete,
      notifyOnUpload: share.notifyOnUpload,
      notifyOnDelete: share.notifyOnDelete,
      notifyOnModify: share.notifyOnModify,
      notifyChannels: [...share.notifyChannels],
      expiresAt: share.expiresAt ? share.expiresAt.slice(0, 16) : "",
      message: share.message ?? "",
    };
    rateLimitInputs.value = {};
    for (const ch of share.notifyChannels) {
      rateLimitInputs.value[ch] = fromMinutes(share.notifyRateLimits[ch]);
    }
  },
  { immediate: true },
);

// ── Save helpers ──────────────────────────────────────────────────────────────

async function patch(
  data: Parameters<typeof updateShare>[1],
): Promise<boolean> {
  if (!props.share) return false;
  try {
    const updated = await updateShare(props.share.id, data);
    emit("updated", updated);
    return true;
  } catch (err: unknown) {
    toast.add({
      title: "Update failed",
      description: apiErrorMessage(err),
      color: "error",
    });
    return false;
  }
}

const messageSaving = ref(false);

function toggleChannel(channel: string, enabled: boolean) {
  if (!local.value) return;
  if (enabled) {
    local.value.notifyChannels.push(channel);
    rateLimitInputs.value[channel] =
      channel === "email"
        ? { count: "1", period: "day" }
        : { count: "", period: "day" };
  } else {
    local.value.notifyChannels = local.value.notifyChannels.filter(
      (c) => c !== channel,
    );
    const { [channel]: _removed, ...rest } = rateLimitInputs.value;
    rateLimitInputs.value = rest;
  }
  patch({
    notifyChannels: local.value.notifyChannels,
    notifyRateLimits: currentRateLimits(),
  });
}

function applyRateLimit(_channel: string) {
  patch({ notifyRateLimits: currentRateLimits() });
}

function saveExpiry() {
  if (!local.value) return;
  patch({ expiresAt: local.value.expiresAt || null });
}

async function saveMessage() {
  if (!local.value) return;
  messageSaving.value = true;
  const ok = await patch({ message: local.value.message.trim() || null });
  messageSaving.value = false;
  if (ok) toast.add({ title: "Message saved", color: "success" });
}

const notifyActive = computed(
  () =>
    !!local.value &&
    (local.value.notifyOnUpload ||
      local.value.notifyOnDelete ||
      local.value.notifyOnModify),
);
</script>

<template>
  <UModal
    :open="open"
    :title="share ? `Share with ${share.granteeUsername}` : ''"
    :ui="{ content: 'sm:max-w-md' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div v-if="local" class="space-y-5">
        <!-- Permissions -->
        <div class="space-y-2">
          <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Permissions
          </p>
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-sm text-gray-700 dark:text-gray-300">Read</span>
              <span class="text-xs text-gray-400 italic">always granted</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-sm text-gray-700 dark:text-gray-300"
                >Write</span
              >
              <USwitch
                v-model="local.permWrite"
                @update:model-value="patch({ write: $event })"
              />
            </div>
            <div class="flex items-center justify-between">
              <span class="text-sm text-gray-700 dark:text-gray-300"
                >Modify</span
              >
              <USwitch
                v-model="local.permModify"
                @update:model-value="patch({ modify: $event })"
              />
            </div>
            <div class="flex items-center justify-between">
              <span class="text-sm text-gray-700 dark:text-gray-300"
                >Delete</span
              >
              <USwitch
                v-model="local.permDelete"
                @update:model-value="patch({ delete: $event })"
              />
            </div>
          </div>
        </div>

        <USeparator />

        <!-- Expiry -->
        <div class="space-y-1.5">
          <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Expiry
          </p>
          <div class="flex items-center gap-2">
            <UInput
              v-model="local.expiresAt"
              type="datetime-local"
              size="sm"
              class="flex-1"
            />
            <UButton size="sm" variant="soft" @click="saveExpiry">
              Save
            </UButton>
            <UButton
              v-if="local.expiresAt"
              size="sm"
              variant="ghost"
              icon="i-lucide-x"
              title="Clear expiry"
              @click="
                local.expiresAt = '';
                saveExpiry();
              "
            />
          </div>
        </div>

        <USeparator />

        <!-- Message -->
        <div class="space-y-1.5">
          <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Message
          </p>
          <RichTextEditor v-model="local.message" />
          <div class="flex items-center gap-2">
            <UButton
              size="sm"
              variant="soft"
              :loading="messageSaving"
              icon="i-lucide-check"
              @click="saveMessage"
            >
              Save
            </UButton>
            <UButton
              v-if="local.message"
              size="sm"
              variant="ghost"
              icon="i-lucide-x"
              title="Clear message"
              :disabled="messageSaving"
              @click="
                local.message = '';
                saveMessage();
              "
            />
          </div>
        </div>

        <USeparator />

        <!-- Notifications -->
        <div class="space-y-3">
          <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Notify me when…
          </p>
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-sm text-gray-700 dark:text-gray-300"
                >Files are uploaded</span
              >
              <USwitch
                v-model="local.notifyOnUpload"
                @update:model-value="patch({ notifyOnUpload: $event })"
              />
            </div>
            <div class="flex items-center justify-between">
              <span class="text-sm text-gray-700 dark:text-gray-300"
                >Files or folders deleted</span
              >
              <USwitch
                v-model="local.notifyOnDelete"
                @update:model-value="patch({ notifyOnDelete: $event })"
              />
            </div>
            <div class="flex items-center justify-between">
              <span class="text-sm text-gray-700 dark:text-gray-300"
                >Files or folders renamed/moved</span
              >
              <USwitch
                v-model="local.notifyOnModify"
                @update:model-value="patch({ notifyOnModify: $event })"
              />
            </div>
          </div>

          <!-- Channels + rate limits -->
          <div v-if="notifyActive" class="space-y-2 pt-1">
            <p class="text-xs text-gray-500">
              Additional channels (inbox is always included)
            </p>
            <div class="space-y-3">
              <div v-for="ch in channelOptions" :key="ch.channel">
                <div class="flex items-center justify-between mb-1">
                  <span class="text-sm text-gray-700 dark:text-gray-300">{{
                    ch.label
                  }}</span>
                  <UCheckbox
                    :model-value="local.notifyChannels.includes(ch.channel)"
                    @update:model-value="
                      toggleChannel(ch.channel, $event === true)
                    "
                  />
                </div>
                <div
                  v-if="local.notifyChannels.includes(ch.channel)"
                  class="flex items-center gap-2 pl-1"
                >
                  <span class="text-xs text-gray-400">Max</span>
                  <UInput
                    :model-value="rateLimitInputs[ch.channel]?.count ?? ''"
                    type="number"
                    min="1"
                    placeholder="∞"
                    size="xs"
                    class="w-16"
                    @update:model-value="
                      (v) => {
                        if (rateLimitInputs[ch.channel])
                          rateLimitInputs[ch.channel]!.count = String(v);
                      }
                    "
                    @blur="applyRateLimit(ch.channel)"
                  />
                  <USelect
                    :model-value="rateLimitInputs[ch.channel]?.period ?? 'day'"
                    :items="periodOptions"
                    size="xs"
                    class="w-24"
                    @update:model-value="
                      (v: 'hour' | 'day') => {
                        if (rateLimitInputs[ch.channel])
                          rateLimitInputs[ch.channel]!.period = v;
                        applyRateLimit(ch.channel);
                      }
                    "
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <UButton variant="ghost" @click="emit('update:open', false)">
        Close
      </UButton>
    </template>
  </UModal>
</template>
