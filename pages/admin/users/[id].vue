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
  age: number | null
  roles: string[]
  created_at: string
}

interface Role {
  id: string
  name: string
}

const route = useRoute()
const toast = useToast()

const loading = ref(true)
const saving = ref(false)
const deleting = ref(false)
const error = ref<string | null>(null)
const userData = ref<User | null>(null)
const availableRoles = ref<Role[]>([])

const form = ref({
  email: '',
  username: '',
  first_name: '',
  last_name: '',
  age: '' as string | number,
  roles: [] as string[],
})

async function fetchUser() {
  loading.value = true
  error.value = null
  try {
    const [data, rolesData] = await Promise.all([
      $fetch<User>(`/api/user/users/${route.params.id}`),
      $fetch<{ roles: Role[] }>('/api/user/roles'),
    ])
    userData.value = data
    availableRoles.value = rolesData.roles
    form.value = {
      email: data.email,
      username: data.username,
      first_name: data.first_name ?? '',
      last_name: data.last_name ?? '',
      age: data.age ?? '',
      roles: [...data.roles],
    }
  }
  catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    error.value = e?.data?.error ?? e?.message ?? 'Failed to load user'
  }
  finally {
    loading.value = false
  }
}

async function saveUser() {
  saving.value = true
  error.value = null
  try {
    await $fetch(`/api/user/users/${route.params.id}`, {
      method: 'PUT',
      body: {
        email: form.value.email || undefined,
        username: form.value.username || undefined,
        first_name: form.value.first_name || undefined,
        last_name: form.value.last_name || undefined,
        age: form.value.age !== '' ? Number(form.value.age) : undefined,
        roles: form.value.roles,
      },
    })
    toast.add({ title: 'User updated', color: 'success' })
    await navigateTo('/admin/users')
  }
  catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    error.value = e?.data?.error ?? e?.message ?? 'Failed to save user'
  }
  finally {
    saving.value = false
  }
}

async function deleteUser() {
  if (!userData.value) return
  if (!confirm(`Delete user "${userData.value.username}"? This cannot be undone.`)) return
  deleting.value = true
  try {
    await $fetch(`/api/user/users/${route.params.id}`, { method: 'DELETE' })
    toast.add({ title: 'User deleted', color: 'success' })
    await navigateTo('/admin/users')
  }
  catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    error.value = e?.data?.error ?? e?.message ?? 'Failed to delete user'
  }
  finally {
    deleting.value = false
  }
}

onMounted(fetchUser)
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">
        Edit User
      </h1>
      <UButton to="/admin/users" variant="ghost" size="sm">
        Back to Users
      </UButton>
    </div>

    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl" />
    </div>

    <UCard v-else-if="userData" class="max-w-lg">
      <form @submit.prevent="saveUser">
        <div class="space-y-4">
          <UFormField label="IDP ID">
            <UInput :model-value="userData.idp_id" disabled />
          </UFormField>

          <div class="grid grid-cols-2 gap-3">
            <UFormField label="First name">
              <UInput v-model="form.first_name" />
            </UFormField>
            <UFormField label="Last name">
              <UInput v-model="form.last_name" />
            </UFormField>
          </div>

          <UFormField label="Username" required>
            <UInput v-model="form.username" required />
          </UFormField>

          <UFormField label="Email" required>
            <UInput v-model="form.email" type="email" required />
          </UFormField>

          <UFormField label="Age">
            <UInput v-model="form.age" type="number" min="0" />
          </UFormField>

          <UFormField label="Roles">
            <div class="flex flex-wrap gap-2">
              <label v-for="role in availableRoles" :key="role.name" class="flex items-center gap-1.5 text-sm cursor-pointer">
                <input v-model="form.roles" type="checkbox" :value="role.name" class="rounded">
                {{ role.name }}
              </label>
            </div>
          </UFormField>

          <div class="flex justify-between pt-2">
            <UButton type="button" color="error" variant="ghost" :loading="deleting" @click="deleteUser">
              Delete User
            </UButton>
            <div class="flex gap-2">
              <UButton to="/admin/users" variant="ghost">
                Cancel
              </UButton>
              <UButton type="submit" :loading="saving">
                Save
              </UButton>
            </div>
          </div>
        </div>
      </form>
    </UCard>
  </div>
</template>
