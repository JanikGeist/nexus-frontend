<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
definePageMeta({
  middleware: ["admin"],
});

const toast = useToast();
const sending = ref(false);
const error = ref<string | null>(null);
const success = ref(false);

interface Role {
  id: number;
  name: string;
}

interface User {
  id: string;
  username: string;
}

const roles = ref<Role[]>([]);
const userSearch = ref("");
const searchResults = ref<User[]>([]);
const selectedUsers = ref<User[]>([]);
let searchTimer: ReturnType<typeof setTimeout> | null = null;
let searchAbort: AbortController | null = null;

function toggleUserSelection(user: User) {
  const idx = form.value.recipientUserIds.indexOf(user.id);
  if (idx === -1) {
    form.value.recipientUserIds.push(user.id);
    if (!selectedUsers.value.find((u) => u.id === user.id))
      selectedUsers.value.push(user);
  } else {
    form.value.recipientUserIds.splice(idx, 1);
    selectedUsers.value = selectedUsers.value.filter((u) => u.id !== user.id);
  }
}

const form = ref({
  recipientType: "role" as "user" | "role" | "users",
  recipientRole: "",
  recipientUserId: "",
  recipientUserIds: [] as string[],
  channels: ["browser"] as string[],
  title: "",
  body: "",
  ttlDays: 30,
  emailSubject: "",
  emailHtmlBody: "",
  discordContent: "",
});

const channelOptions = ["email", "discord", "browser"];

onMounted(async () => {
  const rolesData = await $fetch<{ items: Role[] }>("/api/user/roles");
  roles.value = rolesData.items;
});

watch(
  () => form.value.recipientType,
  () => {
    userSearch.value = "";
    searchResults.value = [];
    selectedUsers.value = [];
    form.value.recipientUserIds = [];
  },
);

watch(userSearch, (q) => {
  if (searchTimer) clearTimeout(searchTimer);
  searchAbort?.abort();
  if (!q.trim()) {
    searchResults.value = [];
    return;
  }
  searchTimer = setTimeout(async () => {
    searchAbort = new AbortController();
    try {
      const data = await $fetch<{ items: User[] }>("/api/user/users", {
        query: { search: q.trim(), pageSize: 20 },
        signal: searchAbort.signal,
      });
      searchResults.value = data.items;
    } catch {
      /* aborted or failed — leave results as-is */
    }
  }, 300);
});

const recipientTypeOptions = [
  { label: "Single user", value: "user" },
  { label: "Role group", value: "role" },
  { label: "User list", value: "users" },
];

const roleOptions = computed(() =>
  roles.value.map((r) => ({ label: r.name, value: r.name })),
);

async function send() {
  if (!form.value.title.trim() || !form.value.body.trim()) {
    error.value = "Title and body are required";
    return;
  }
  sending.value = true;
  error.value = null;
  success.value = false;
  try {
    const body: Record<string, unknown> = {
      recipientType: form.value.recipientType,
      channels: form.value.channels,
      message: { title: form.value.title, body: form.value.body },
      ttlDays: form.value.ttlDays,
    };

    if (form.value.recipientType === "user")
      body["recipientUserId"] = form.value.recipientUserId;
    if (form.value.recipientType === "role")
      body["recipientRole"] = form.value.recipientRole;
    if (form.value.recipientType === "users")
      body["recipientUserIds"] = form.value.recipientUserIds;

    const overrides: Record<string, Record<string, unknown>> = {};
    if (
      form.value.channels.includes("email") &&
      (form.value.emailSubject || form.value.emailHtmlBody)
    ) {
      overrides["email"] = {
        subject: form.value.emailSubject || undefined,
        htmlBody: form.value.emailHtmlBody || undefined,
      };
    }
    if (form.value.channels.includes("discord") && form.value.discordContent) {
      overrides["discord"] = { content: form.value.discordContent };
    }
    if (Object.keys(overrides).length) body["channelOverrides"] = overrides;

    await $fetch("/api/notifications/admin/notifications", {
      method: "POST",
      body,
    });
    success.value = true;
    toast.add({ title: "Notification sent", color: "success" });
    form.value.title = "";
    form.value.body = "";
  } catch (err: unknown) {
    error.value = apiErrorMessage(err, "Failed to send");
  } finally {
    sending.value = false;
  }
}
</script>

<template>
  <div class="max-w-2xl mx-auto">
    <h1 class="text-2xl font-bold mb-6">Send Notification</h1>

    <UCard>
      <form class="space-y-5" @submit.prevent="send">
        <UAlert v-if="error" color="error" :title="error" />

        <UFormField label="Recipient type" class="w-full">
          <USelect
            v-model="form.recipientType"
            :items="recipientTypeOptions"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="form.recipientType === 'role'"
          label="Role"
          class="w-full"
        >
          <USelect
            v-model="form.recipientRole"
            :items="roleOptions"
            placeholder="Select role"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="form.recipientType === 'user'"
          label="User"
          class="w-full"
        >
          <UInput
            v-model="userSearch"
            placeholder="Search users…"
            icon="i-lucide-search"
            class="w-full mb-2"
          />
          <div
            class="w-full max-h-48 overflow-y-auto rounded-md border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-800"
          >
            <p
              v-if="!userSearch.trim()"
              class="px-3 py-2 text-sm text-gray-500"
            >
              Type to search for a user.
            </p>
            <p
              v-else-if="searchResults.length === 0"
              class="px-3 py-2 text-sm text-gray-500"
            >
              No users found.
            </p>
            <label
              v-for="u in searchResults"
              :key="u.id"
              class="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              :class="
                form.recipientUserId === u.id
                  ? 'bg-primary-50 dark:bg-primary-900/20'
                  : ''
              "
              @click="form.recipientUserId = u.id"
            >
              <UIcon
                :name="
                  form.recipientUserId === u.id
                    ? 'i-lucide-circle-check'
                    : 'i-lucide-circle'
                "
                class="w-4 h-4 shrink-0"
                :class="
                  form.recipientUserId === u.id
                    ? 'text-primary-500'
                    : 'text-gray-300 dark:text-gray-600'
                "
              />
              <span class="text-sm">{{ u.username }}</span>
            </label>
          </div>
          <p v-if="form.recipientUserId" class="mt-1.5 text-xs text-gray-500">
            Selected:
            {{
              searchResults.find((u) => u.id === form.recipientUserId)
                ?.username ?? form.recipientUserId
            }}
          </p>
        </UFormField>

        <UFormField
          v-if="form.recipientType === 'users'"
          label="Users"
          class="w-full"
        >
          <div
            v-if="selectedUsers.length > 0"
            class="w-full rounded-md border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-800 mb-2"
          >
            <label
              v-for="u in selectedUsers"
              :key="u.id"
              class="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              @click="toggleUserSelection(u)"
            >
              <UCheckbox :model-value="true" />
              <span class="text-sm">{{ u.username }}</span>
            </label>
          </div>
          <UInput
            v-model="userSearch"
            placeholder="Search to add users…"
            icon="i-lucide-search"
            class="w-full mb-2"
          />
          <div
            class="w-full max-h-48 overflow-y-auto rounded-md border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-800"
          >
            <p
              v-if="!userSearch.trim()"
              class="px-3 py-2 text-sm text-gray-500"
            >
              Type to search for users.
            </p>
            <p
              v-else-if="
                searchResults.filter(
                  (u) => !form.recipientUserIds.includes(u.id),
                ).length === 0
              "
              class="px-3 py-2 text-sm text-gray-500"
            >
              No users found.
            </p>
            <label
              v-for="u in searchResults.filter(
                (u) => !form.recipientUserIds.includes(u.id),
              )"
              :key="u.id"
              class="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              @click="toggleUserSelection(u)"
            >
              <UCheckbox :model-value="false" />
              <span class="text-sm">{{ u.username }}</span>
            </label>
          </div>
        </UFormField>

        <USeparator />

        <UFormField label="Title" required class="w-full">
          <UInput
            v-model="form.title"
            placeholder="Notification title"
            class="w-full"
            required
          />
        </UFormField>

        <UFormField label="Body" required class="w-full">
          <UTextarea
            v-model="form.body"
            placeholder="Notification body"
            :rows="4"
            class="w-full"
            required
          />
        </UFormField>

        <USeparator />

        <div>
          <p class="text-sm font-medium mb-2">Channels</p>
          <div class="flex gap-4">
            <UCheckbox
              v-for="ch in channelOptions"
              :id="`channel-${ch}`"
              :key="ch"
              :model-value="form.channels.includes(ch)"
              :label="ch"
              @update:model-value="
                (v) =>
                  v
                    ? form.channels.push(ch)
                    : form.channels.splice(form.channels.indexOf(ch), 1)
              "
            />
          </div>
          <p
            v-if="form.channels.length === 0"
            class="mt-1.5 text-xs text-gray-500"
          >
            No channels selected — notification will be added to inbox only.
          </p>
        </div>

        <UFormField label="Expires after (days)" class="w-full">
          <UInput
            v-model="form.ttlDays"
            type="number"
            min="1"
            max="365"
            class="w-full"
          />
        </UFormField>

        <template v-if="form.channels.includes('email')">
          <USeparator label="Email overrides" />
          <UFormField label="Subject" class="w-full">
            <UInput
              v-model="form.emailSubject"
              placeholder="Defaults to notification title"
              class="w-full"
            />
          </UFormField>
          <UFormField label="HTML body" class="w-full">
            <UTextarea
              v-model="form.emailHtmlBody"
              placeholder="Leave empty to use default template"
              :rows="4"
              class="w-full"
            />
          </UFormField>
        </template>

        <template v-if="form.channels.includes('discord')">
          <USeparator label="Discord overrides" />
          <UFormField label="Message content" class="w-full">
            <UTextarea
              v-model="form.discordContent"
              placeholder="Defaults to **title**\nbody"
              :rows="3"
              class="w-full"
            />
          </UFormField>
        </template>

        <div class="flex justify-end pt-2">
          <UButton type="submit" :loading="sending"> Send </UButton>
        </div>
      </form>
    </UCard>
  </div>
</template>
