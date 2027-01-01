<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
interface AdminUser {
  id: string;
  idpId: string; // Keycloak sub — use this when calling nexus-files admin API
  email: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  roles: string[];
}

const emit = defineEmits<{
  select: [user: AdminUser];
}>();

const loading = ref(true);
const searching = ref(false);
const error = ref<string | null>(null);
const users = ref<AdminUser[]>([]);
const search = ref("");

// The server searches (username, email, names); only the latest answer counts.
let latestRequest = 0;

async function fetchUsers() {
  const request = ++latestRequest;
  searching.value = true;
  error.value = null;
  try {
    const data = await $fetch<{ items: AdminUser[] }>("/api/user/users", {
      query: { search: search.value.trim() || undefined, pageSize: 50 },
    });
    if (request === latestRequest) users.value = data.items;
  } catch (err: unknown) {
    if (request === latestRequest)
      error.value = apiErrorMessage(err, "Failed to load users");
  } finally {
    if (request === latestRequest) {
      searching.value = false;
      loading.value = false;
    }
  }
}

let debounce: ReturnType<typeof setTimeout> | undefined;
watch(search, () => {
  clearTimeout(debounce);
  debounce = setTimeout(fetchUsers, 300);
});
onBeforeUnmount(() => clearTimeout(debounce));

function displayName(user: AdminUser): string {
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
  return name || user.username;
}

onMounted(fetchUsers);
</script>

<template>
  <div>
    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>

    <template v-else>
      <UInput
        v-model="search"
        placeholder="Search users…"
        icon="i-lucide-search"
        :loading="searching"
        class="mb-4 max-w-sm"
      />

      <UCard>
        <ul class="divide-y divide-gray-100 dark:divide-gray-800 -my-3">
          <li
            v-for="user in users"
            :key="user.id"
            class="flex items-center gap-3 py-3 px-1 hover:bg-gray-50 dark:hover:bg-gray-900 rounded cursor-pointer transition-colors group"
            @click="emit('select', user)"
          >
            <UAvatar :alt="displayName(user)" size="sm" />
            <div class="flex-1 min-w-0">
              <p class="text-sm font-medium truncate">
                {{ displayName(user) }}
              </p>
              <p class="text-xs text-gray-400 truncate">{{ user.email }}</p>
            </div>
            <div class="flex flex-wrap gap-1 hidden sm:flex">
              <UBadge
                v-for="role in user.roles"
                :key="role"
                size="sm"
                variant="subtle"
              >
                {{ role }}
              </UBadge>
            </div>
            <UIcon
              name="i-lucide-chevron-right"
              class="text-gray-400 w-4 h-4 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
            />
          </li>
          <li
            v-if="users.length === 0"
            class="py-8 text-center text-sm text-gray-400"
          >
            No users found.
          </li>
        </ul>
      </UCard>
    </template>
  </div>
</template>
