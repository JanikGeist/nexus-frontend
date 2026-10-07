<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
definePageMeta({
  middleware: ["admin"],
});

interface User {
  id: string;
  idpId: string;
  email: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  roles: string[];
  createdAt: string;
}

interface Role {
  id: string;
  name: string;
}

const PAGE_SIZE = 20;

const toast = useToast();
const route = useRoute();
const router = useRouter();
const loading = ref(true);
const error = ref<string | null>(null);
const users = ref<User[]>([]);
const total = ref(0);
const availableRoles = ref<Role[]>([]);

// Search and page live in the query string, so they survive a reload and the back button.
const search = ref(typeof route.query.q === "string" ? route.query.q : "");
const page = ref(Math.max(1, Number(route.query.page) || 1));

const showCreateModal = ref(false);
const creating = ref(false);
const createError = ref<string | null>(null);
const createForm = ref({
  username: "",
  email: "",
  password: "",
  firstName: "",
  lastName: "",
  age: "",
  roles: [] as string[],
});

const deletingId = ref<string | null>(null);

// Only the latest request may fill the table: an older search answering late
// would otherwise overwrite the results of what is typed now.
let latestRequest = 0;

async function fetchUsers() {
  const request = ++latestRequest;
  loading.value = true;
  error.value = null;
  try {
    const data = await $fetch<{ items: User[]; total: number }>(
      "/api/user/users",
      {
        query: {
          search: search.value.trim() || undefined,
          page: page.value,
          pageSize: PAGE_SIZE,
        },
      },
    );
    if (request !== latestRequest) return;
    const lastPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
    if (data.items.length === 0 && page.value > lastPage) {
      // Past the end (the last user on the last page was deleted, or an old
      // ?page= in the URL): go to the last page, which the page watcher loads.
      page.value = lastPage;
      return;
    }
    users.value = data.items;
    total.value = data.total;
  } catch (err: unknown) {
    if (request === latestRequest)
      error.value = apiErrorMessage(err, "Failed to load");
  } finally {
    if (request === latestRequest) loading.value = false;
  }
}

async function fetchRoles() {
  try {
    availableRoles.value = (
      await $fetch<{ items: Role[] }>("/api/user/roles")
    ).items;
  } catch (err: unknown) {
    error.value = apiErrorMessage(err, "Failed to load roles");
  }
}

function syncQuery() {
  router.replace({
    query: {
      ...(search.value.trim() ? { q: search.value.trim() } : {}),
      ...(page.value > 1 ? { page: String(page.value) } : {}),
    },
  });
}

let debounce: ReturnType<typeof setTimeout> | undefined;
watch(search, () => {
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    // From a later page, resetting the page triggers the page watcher's fetch.
    if (page.value !== 1) {
      page.value = 1;
      return;
    }
    syncQuery();
    fetchUsers();
  }, 300);
});
watch(page, () => {
  syncQuery();
  fetchUsers();
});
onBeforeUnmount(() => clearTimeout(debounce));

function openCreateModal() {
  createForm.value = {
    username: "",
    email: "",
    password: "",
    firstName: "",
    lastName: "",
    age: "",
    roles: ["ROLE_USER"],
  };
  createError.value = null;
  showCreateModal.value = true;
}

async function createUser() {
  creating.value = true;
  createError.value = null;
  try {
    await $fetch("/api/user/users", {
      method: "POST",
      body: {
        username: createForm.value.username,
        email: createForm.value.email,
        password: createForm.value.password,
        firstName: createForm.value.firstName || undefined,
        lastName: createForm.value.lastName || undefined,
        age:
          createForm.value.age !== ""
            ? Number(createForm.value.age)
            : undefined,
        roles: createForm.value.roles,
      },
    });
    showCreateModal.value = false;
    toast.add({ title: "User created", color: "success" });
    await fetchUsers();
  } catch (err: unknown) {
    createError.value = apiErrorMessage(err, "Failed to create user");
  } finally {
    creating.value = false;
  }
}

async function deleteUser(user: User) {
  if (!confirm(`Delete user "${user.username}"? This cannot be undone.`))
    return;
  deletingId.value = user.id;
  try {
    await $fetch(`/api/user/users/${user.id}`, { method: "DELETE" });
    toast.add({ title: "User deleted", color: "success" });
    await fetchUsers();
  } catch (err: unknown) {
    toast.add({
      title: apiErrorMessage(err, "Failed to delete user"),
      color: "error",
    });
  } finally {
    deletingId.value = null;
  }
}

onMounted(() => {
  fetchUsers();
  fetchRoles();
});

const columns = [
  { accessorKey: "name", header: "Name" },
  { accessorKey: "email", header: "Email" },
  { accessorKey: "roles", header: "Roles" },
  { id: "actions", header: "" },
];
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">Users</h1>
      <div class="flex gap-2">
        <UButton size="sm" @click="openCreateModal">New User</UButton>
        <UButton to="/admin" variant="ghost" size="sm">Back to Admin</UButton>
      </div>
    </div>

    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <UInput
      v-model="search"
      icon="i-lucide-search"
      placeholder="Search by name, username or email"
      class="w-full sm:max-w-sm mb-4"
      :maxlength="200"
    />

    <UTable :data="users" :columns="columns" :loading="loading">
      <template #name-cell="{ row }">
        <div>
          <p class="font-medium">
            {{
              [row.original.firstName, row.original.lastName]
                .filter(Boolean)
                .join(" ") || row.original.username
            }}
          </p>
          <p class="text-xs text-gray-500">{{ row.original.username }}</p>
        </div>
      </template>
      <template #roles-cell="{ row }">
        <div class="flex flex-wrap gap-1">
          <UBadge
            v-for="role in row.original.roles"
            :key="role"
            size="sm"
            variant="subtle"
            >{{ role }}</UBadge
          >
        </div>
      </template>
      <template #actions-cell="{ row }">
        <div class="flex gap-1 justify-end">
          <UButton
            :to="`/admin/users/${row.original.id}`"
            size="xs"
            variant="ghost"
            >Edit</UButton
          >
          <UButton
            size="xs"
            variant="ghost"
            color="error"
            :loading="deletingId === row.original.id"
            @click="deleteUser(row.original)"
            >Delete</UButton
          >
        </div>
      </template>
    </UTable>

    <div v-if="total > PAGE_SIZE" class="flex justify-center mt-6">
      <UPagination
        v-model:page="page"
        :total="total"
        :items-per-page="PAGE_SIZE"
      />
    </div>

    <UModal v-model:open="showCreateModal" title="New User">
      <template #body>
        <form class="space-y-4" @submit.prevent="createUser">
          <UAlert v-if="createError" color="error" :title="createError" />
          <div class="grid grid-cols-2 gap-3">
            <UFormField label="First name">
              <UInput v-model="createForm.firstName" />
            </UFormField>
            <UFormField label="Last name">
              <UInput v-model="createForm.lastName" />
            </UFormField>
          </div>
          <UFormField label="Username" required>
            <UInput v-model="createForm.username" required />
          </UFormField>
          <UFormField label="Email" required>
            <UInput v-model="createForm.email" type="email" required />
          </UFormField>
          <UFormField label="Temporary password" required>
            <UInput v-model="createForm.password" type="password" required />
          </UFormField>
          <UFormField label="Age">
            <UInput v-model="createForm.age" type="number" min="0" />
          </UFormField>
          <UFormField label="Roles">
            <div class="flex flex-wrap gap-2">
              <label
                v-for="role in availableRoles"
                :key="role.name"
                class="flex items-center gap-1.5 text-sm cursor-pointer"
              >
                <input
                  v-model="createForm.roles"
                  type="checkbox"
                  :value="role.name"
                  class="rounded"
                />
                {{ role.name }}
              </label>
            </div>
          </UFormField>
          <div class="flex justify-end gap-2 pt-2">
            <UButton variant="ghost" @click="showCreateModal = false"
              >Cancel</UButton
            >
            <UButton type="submit" :loading="creating">Create</UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
