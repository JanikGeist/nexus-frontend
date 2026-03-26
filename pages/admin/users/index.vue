<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})

interface User {
  id: string
  idp_id: string
  email: string
  username: string
  first_name: string | null
  last_name: string | null
  roles: string[]
  created_at: string
}

interface Role {
  id: string
  name: string
}

const toast = useToast()
const loading = ref(true)
const error = ref<string | null>(null)
const users = ref<User[]>([])
const availableRoles = ref<Role[]>([])

const showCreateModal = ref(false)
const creating = ref(false)
const createError = ref<string | null>(null)
const createForm = ref({ username: '', email: '', password: '', first_name: '', last_name: '', age: '', roles: [] as string[] })

const deletingId = ref<string | null>(null)

async function fetchUsers() {
  loading.value = true
  error.value = null
  try {
    const [usersData, rolesData] = await Promise.all([
      $fetch<{ users: User[] }>('/api/user/users'),
      $fetch<{ roles: Role[] }>('/api/user/roles'),
    ])
    users.value = usersData.users
    availableRoles.value = rolesData.roles
  }
  catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    error.value = e?.data?.error ?? e?.message ?? 'Failed to load'
  }
  finally {
    loading.value = false
  }
}

function openCreateModal() {
  createForm.value = { username: '', email: '', password: '', first_name: '', last_name: '', age: '', roles: ['ROLE_USER'] }
  createError.value = null
  showCreateModal.value = true
}

async function createUser() {
  creating.value = true
  createError.value = null
  try {
    await $fetch('/api/user/users', {
      method: 'POST',
      body: {
        username: createForm.value.username,
        email: createForm.value.email,
        password: createForm.value.password,
        first_name: createForm.value.first_name || undefined,
        last_name: createForm.value.last_name || undefined,
        age: createForm.value.age !== '' ? Number(createForm.value.age) : undefined,
        roles: createForm.value.roles,
      },
    })
    showCreateModal.value = false
    toast.add({ title: 'User created', color: 'success' })
    await fetchUsers()
  }
  catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    createError.value = e?.data?.error ?? e?.message ?? 'Failed to create user'
  }
  finally {
    creating.value = false
  }
}

async function deleteUser(user: User) {
  if (!confirm(`Delete user "${user.username}"? This cannot be undone.`)) return
  deletingId.value = user.id
  try {
    await $fetch(`/api/user/users/${user.id}`, { method: 'DELETE' })
    toast.add({ title: 'User deleted', color: 'success' })
    await fetchUsers()
  }
  catch (err: unknown) {
    toast.add({ title: (err as { data?: { error?: string } })?.data?.error ?? 'Failed to delete user', color: 'error' })
  }
  finally {
    deletingId.value = null
  }
}

onMounted(fetchUsers)

const columns = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'email', header: 'Email' },
  { accessorKey: 'roles', header: 'Roles' },
  { id: 'actions', header: '' },
]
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

    <UTable :data="users" :columns="columns" :loading="loading">
      <template #name-cell="{ row }">
        <div>
          <p class="font-medium">{{ [row.original.first_name, row.original.last_name].filter(Boolean).join(' ') || row.original.username }}</p>
          <p class="text-xs text-gray-500">{{ row.original.username }}</p>
        </div>
      </template>
      <template #roles-cell="{ row }">
        <div class="flex flex-wrap gap-1">
          <UBadge v-for="role in row.original.roles" :key="role" size="sm" variant="subtle">{{ role }}</UBadge>
        </div>
      </template>
      <template #actions-cell="{ row }">
        <div class="flex gap-1 justify-end">
          <UButton :to="`/admin/users/${row.original.id}`" size="xs" variant="ghost">Edit</UButton>
          <UButton size="xs" variant="ghost" color="error" :loading="deletingId === row.original.id" @click="deleteUser(row.original)">Delete</UButton>
        </div>
      </template>
    </UTable>

    <UModal v-model:open="showCreateModal" title="New User">
      <template #body>
        <form class="space-y-4" @submit.prevent="createUser">
          <UAlert v-if="createError" color="error" :title="createError" />
          <div class="grid grid-cols-2 gap-3">
            <UFormField label="First name">
              <UInput v-model="createForm.first_name" />
            </UFormField>
            <UFormField label="Last name">
              <UInput v-model="createForm.last_name" />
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
              <label v-for="role in availableRoles" :key="role.name" class="flex items-center gap-1.5 text-sm cursor-pointer">
                <input v-model="createForm.roles" type="checkbox" :value="role.name" class="rounded">
                {{ role.name }}
              </label>
            </div>
          </UFormField>
          <div class="flex justify-end gap-2 pt-2">
            <UButton variant="ghost" @click="showCreateModal = false">Cancel</UButton>
            <UButton type="submit" :loading="creating">Create</UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
