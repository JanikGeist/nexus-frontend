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

const route = useRoute()
const toast = useToast()

const loading = ref(true)
const saving = ref(false)
const error = ref<string | null>(null)
const userData = ref<User | null>(null)

const form = ref({
  email: '',
  username: '',
  roles: '' as string,
})

async function fetchUser() {
  loading.value = true
  try {
    const data = await $fetch<User>(`/api/user/users/${route.params.id}`)
    userData.value = data
    form.value = {
      email: data.email,
      username: data.username,
      roles: data.roles.join(', '),
    }
  }
  catch (err: any) {
    error.value = err?.message ?? 'Failed to load user'
  }
  finally {
    loading.value = false
  }
}

async function saveUser() {
  saving.value = true
  error.value = null
  try {
    const roles = form.value.roles.split(',').map(r => r.trim()).filter(Boolean)
    await $fetch(`/api/user/users/${route.params.id}`, {
      method: 'PUT',
      body: {
        email: form.value.email,
        username: form.value.username,
        roles,
      },
    })
    toast.add({ title: 'User updated', color: 'success' })
    await navigateTo('/admin/users')
  }
  catch (err: any) {
    error.value = err?.message ?? 'Failed to save user'
  }
  finally {
    saving.value = false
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

          <UFormField label="Email">
            <UInput v-model="form.email" type="email" required />
          </UFormField>

          <UFormField label="Username">
            <UInput v-model="form.username" required />
          </UFormField>

          <UFormField label="Roles" hint="Comma-separated">
            <UInput v-model="form.roles" placeholder="ROLE_USER, ROLE_ADMIN" />
          </UFormField>

          <div class="flex gap-2 pt-2">
            <UButton type="submit" :loading="saving">
              Save
            </UButton>
            <UButton to="/admin/users" variant="ghost">
              Cancel
            </UButton>
          </div>
        </div>
      </form>
    </UCard>
  </div>
</template>
