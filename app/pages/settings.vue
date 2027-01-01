<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
const { user } = useAuth();
const toast = useToast();

interface ChannelSetting {
  id: string;
  userId: string;
  channel: string;
  enabled: boolean;
  config: Record<string, unknown> | null;
}

const channelSettings = ref<ChannelSetting[]>([]);
const vapidPublicKey = ref("");
const pushSupported = ref(false);
const pushSubscribed = ref(false);
const savingChannel = ref<string | null>(null);

onMounted(async () => {
  pushSupported.value = "serviceWorker" in navigator && "PushManager" in window;
  const [settingsData, vapidData] = await Promise.all([
    $fetch<ChannelSetting[]>("/api/notifications/settings"),
    $fetch<{ publicKey: string }>("/api/notifications/vapid-public-key"),
  ]);
  channelSettings.value = settingsData;
  vapidPublicKey.value = vapidData.publicKey;

  if (pushSupported.value) {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    pushSubscribed.value = !!sub;
  }
});

function getChannelSetting(channel: string): ChannelSetting | undefined {
  return channelSettings.value.find((s) => s.channel === channel);
}

function isChannelEnabled(channel: string): boolean {
  return getChannelSetting(channel)?.enabled ?? true;
}

function getDiscordWebhook(): string {
  return (getChannelSetting("discord")?.config?.["webhookUrl"] as string) ?? "";
}

function getNtfyTopic(): string {
  return (getChannelSetting("ntfy")?.config?.["topic"] as string) ?? "";
}

async function saveChannelToggle(channel: string, enabled: boolean) {
  savingChannel.value = channel;
  const current = getChannelSetting(channel);
  try {
    const updated = await $fetch<ChannelSetting>(
      `/api/notifications/settings/${channel}`,
      {
        method: "PUT",
        body: { enabled, config: current?.config ?? undefined },
      },
    );
    const idx = channelSettings.value.findIndex((s) => s.channel === channel);
    if (idx !== -1) channelSettings.value[idx] = updated;
    else channelSettings.value.push(updated);
  } catch {
    toast.add({ title: "Failed to save setting", color: "error" });
  } finally {
    savingChannel.value = null;
  }
}

async function saveDiscordWebhook(url: string) {
  savingChannel.value = "discord";
  const current = getChannelSetting("discord");
  try {
    const updated = await $fetch<ChannelSetting>(
      "/api/notifications/settings/discord",
      {
        method: "PUT",
        body: {
          enabled: current?.enabled ?? true,
          config: { ...(current?.config ?? {}), webhookUrl: url },
        },
      },
    );
    const idx = channelSettings.value.findIndex((s) => s.channel === "discord");
    if (idx !== -1) channelSettings.value[idx] = updated;
    else channelSettings.value.push(updated);
    toast.add({ title: "Discord webhook saved", color: "success" });
  } catch {
    toast.add({ title: "Failed to save", color: "error" });
  } finally {
    savingChannel.value = null;
  }
}

async function saveNtfyTopic(topic: string) {
  savingChannel.value = "ntfy";
  const current = getChannelSetting("ntfy");
  try {
    const updated = await $fetch<ChannelSetting>(
      "/api/notifications/settings/ntfy",
      {
        method: "PUT",
        body: {
          enabled: current?.enabled ?? true,
          config: { ...(current?.config ?? {}), topic },
        },
      },
    );
    const idx = channelSettings.value.findIndex((s) => s.channel === "ntfy");
    if (idx !== -1) channelSettings.value[idx] = updated;
    else channelSettings.value.push(updated);
    toast.add({ title: "ntfy topic saved", color: "success" });
  } catch (err: unknown) {
    const detail = apiErrorMessage(err, "Unknown error");
    toast.add({ title: "Failed to save", description: detail, color: "error" });
  } finally {
    savingChannel.value = null;
  }
}

const discordWebhookInput = ref("");
const ntfyTopicInput = ref("");
watch(
  channelSettings,
  () => {
    discordWebhookInput.value = getDiscordWebhook();
    ntfyTopicInput.value = getNtfyTopic();
  },
  { immediate: true },
);

async function togglePush(enabled: boolean) {
  if (enabled) {
    if (!vapidPublicKey.value) return;
    savingChannel.value = "push";
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey.value),
      });
      const json = sub.toJSON();
      await $fetch("/api/notifications/push-subscription", {
        method: "POST",
        body: {
          endpoint: json.endpoint,
          p256dh: json.keys?.["p256dh"],
          auth: json.keys?.["auth"],
        },
      });
      pushSubscribed.value = true;
      toast.add({ title: "Browser notifications enabled", color: "success" });
    } catch {
      toast.add({
        title: "Failed to enable push notifications",
        color: "error",
      });
    } finally {
      savingChannel.value = null;
    }
  } else {
    savingChannel.value = "push";
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await $fetch("/api/notifications/push-subscription", {
          method: "DELETE",
          body: { endpoint: sub.endpoint },
        });
        await sub.unsubscribe();
      }
      pushSubscribed.value = false;
      toast.add({ title: "Browser notifications disabled", color: "success" });
    } catch (err: unknown) {
      const detail = apiErrorMessage(err, "Unknown error");
      toast.add({
        title: "Failed to disable push notifications",
        description: detail,
        color: "error",
      });
    } finally {
      savingChannel.value = null;
    }
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return new Uint8Array([...rawData].map((c) => c.charCodeAt(0)));
}
</script>

<template>
  <div class="max-w-lg mx-auto">
    <h1 class="text-2xl font-bold mb-6">Settings</h1>

    <UCard class="mb-6">
      <div class="flex items-center gap-4">
        <UAvatar
          :src="user?.avatarUrl ? `/api/user${user.avatarUrl}` : undefined"
          :alt="
            [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
            user?.username ||
            ''
          "
          size="lg"
        />
        <div class="flex-1 min-w-0">
          <p class="font-semibold truncate">
            {{
              [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
              user?.username
            }}
          </p>
          <p class="text-sm text-gray-500 truncate">
            {{ user?.email }}
          </p>
          <div class="flex flex-wrap gap-1 mt-1">
            <UBadge
              v-for="role in user?.roles"
              :key="role"
              size="xs"
              variant="subtle"
            >
              {{ role }}
            </UBadge>
          </div>
        </div>
        <UButton
          to="/profile"
          variant="ghost"
          size="sm"
          icon="i-lucide-pencil"
        />
      </div>
    </UCard>

    <UCard class="mb-6">
      <template #header>
        <h2 class="text-base font-semibold">Notification settings</h2>
      </template>

      <div class="space-y-4">
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <div>
              <p class="font-medium text-sm">Email notifications</p>
              <p class="text-xs text-gray-500">
                Receive notifications via email
              </p>
            </div>
            <USwitch
              :model-value="isChannelEnabled('email')"
              :loading="savingChannel === 'email'"
              @update:model-value="
                (v: boolean) => saveChannelToggle('email', v)
              "
            />
          </div>
        </div>

        <USeparator />

        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <div>
              <p class="font-medium text-sm">Discord notifications</p>
              <p class="text-xs text-gray-500">
                Receive notifications via Discord webhook
              </p>
            </div>
            <USwitch
              :model-value="isChannelEnabled('discord')"
              :loading="savingChannel === 'discord'"
              @update:model-value="
                (v: boolean) => saveChannelToggle('discord', v)
              "
            />
          </div>
          <div class="flex gap-2">
            <UInput
              v-model="discordWebhookInput"
              placeholder="https://discord.com/api/webhooks/..."
              class="flex-1"
              size="sm"
              :disabled="!isChannelEnabled('discord')"
            />
            <UButton
              size="sm"
              variant="soft"
              :loading="savingChannel === 'discord'"
              :disabled="!isChannelEnabled('discord')"
              @click="saveDiscordWebhook(discordWebhookInput)"
            >
              Save
            </UButton>
          </div>
        </div>

        <USeparator />

        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <div>
              <p class="font-medium text-sm">Phone push (ntfy)</p>
              <p class="text-xs text-gray-500">
                Native push to your phone via the ntfy app
              </p>
            </div>
            <USwitch
              :model-value="isChannelEnabled('ntfy')"
              :loading="savingChannel === 'ntfy'"
              @update:model-value="(v: boolean) => saveChannelToggle('ntfy', v)"
            />
          </div>
          <div class="flex gap-2">
            <UInput
              v-model="ntfyTopicInput"
              placeholder="your-topic-name"
              class="flex-1"
              size="sm"
              :disabled="!isChannelEnabled('ntfy')"
            />
            <UButton
              size="sm"
              variant="soft"
              :loading="savingChannel === 'ntfy'"
              :disabled="!isChannelEnabled('ntfy')"
              @click="saveNtfyTopic(ntfyTopicInput)"
            >
              Save
            </UButton>
          </div>
          <p class="text-xs text-gray-500">
            Install the <span class="font-medium">ntfy</span> app, add server
            <code class="text-xs">https://ntfy.nexusofconstructs.de</code>, and
            subscribe to this topic.
          </p>
        </div>

        <USeparator />

        <div class="flex items-center justify-between">
          <div>
            <p class="font-medium text-sm">Browser push notifications</p>
            <p class="text-xs text-gray-500">
              {{
                pushSupported
                  ? "Receive push notifications in this browser"
                  : "Not supported in this browser"
              }}
            </p>
          </div>
          <USwitch
            v-if="pushSupported"
            :model-value="pushSubscribed"
            :loading="savingChannel === 'push'"
            @update:model-value="togglePush"
          />
        </div>
      </div>
    </UCard>
  </div>
</template>
