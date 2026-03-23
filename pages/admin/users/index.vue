<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})

interface User {
  id: string
  idp_id: string
  email: string
  username: string
  roles: string[]
  created_at: string
  updated_at: string
}

const loading = ref(true)
const error = ref<string | null>(null)
const users = ref<User[]>([])

async function fetchUsers() {
  loading.value = true
  error.value = null
  try {
    const data = await $fetch<{ users: User[] }>('/api/user/users')
    users.value = data.users
  }
  catch (err: any) {
    error.value = err?.message ?? 'Failed to load users'
  }
  finally {
    loading.value = false
  }
}

onMounted(fetchUsers)

const columns = [
  { key: 'username', label: 'Username' },
  { key: 'email', label: 'Email' },
  { key: 'roles', label: 'Roles' },
  { key: 'actions', label: '' },
]
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">
        Users
      </h1>
      <UButton to="/admin" variant="ghost" size="sm">
        Back to Admin
      </UButton>
    </div>

    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl" />
    </div>

    <UTable v-else :data="users" :columns="columns">
      <template #roles-cell="{ row }">
        <div class="flex gap-1">
          <UBadge v-for="role in row.original.roles" :key="role" size="sm" variant="subtle">
            {{ role }}
          </UBadge>
        </div>
      </template>
      <template #actions-cell="{ row }">
        <UButton :to="`/admin/users/${row.original.id}`" size="xs" variant="ghost">
          Edit
        </UButton>
      </template>
    </UTable>
  </div>
</template>
