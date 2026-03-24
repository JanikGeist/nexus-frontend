<script setup lang="ts">
const { user, services, loading, error, fetchMe } = useAuth()
const toast = useToast()

const editing = ref(false)
const saving = ref(false)
const saveError = ref<string | null>(null)

const form = ref({ email: '', first_name: '', last_name: '', age: '' as string | number })

function startEdit() {
  form.value = {
    email: user.value?.email ?? '',
    first_name: user.value?.first_name ?? '',
    last_name: user.value?.last_name ?? '',
    age: user.value?.age ?? '',
  }
  editing.value = true
}

async function saveProfile() {
  saving.value = true
  saveError.value = null
  try {
    const body: Record<string, unknown> = {
      email: form.value.email || undefined,
      first_name: form.value.first_name || undefined,
      last_name: form.value.last_name || undefined,
      age: form.value.age !== '' ? Number(form.value.age) : undefined,
    }
    await $fetch('/api/user/me', { method: 'PUT', body })
    await fetchMe()
    editing.value = false
    toast.add({ title: 'Profile updated', color: 'success' })
  }
  catch (err: any) {
    saveError.value = err?.data?.error ?? err?.message ?? 'Failed to save'
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <h1 class="text-2xl font-bold mb-6">
      Dashboard
    </h1>

    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl" />
    </div>

    <template v-else-if="user">
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        <UCard class="lg:col-span-1">
          <template #header>
            <div class="flex items-center justify-between">
              <h2 class="font-semibold">
                Profile
              </h2>
              <UButton v-if="!editing" size="xs" variant="ghost" @click="startEdit">
                Edit
              </UButton>
            </div>
          </template>

          <div v-if="!editing" class="space-y-2 text-sm">
            <div><span class="text-gray-500">Name</span><p class="font-medium">{{ [user.first_name, user.last_name].filter(Boolean).join(' ') || '—' }}</p></div>
            <div><span class="text-gray-500">Username</span><p class="font-medium">{{ user.username }}</p></div>
            <div><span class="text-gray-500">Email</span><p class="font-medium">{{ user.email }}</p></div>
            <div><span class="text-gray-500">Age</span><p class="font-medium">{{ user.age ?? '—' }}</p></div>
            <div class="flex flex-wrap gap-1 pt-1">
              <UBadge v-for="role in user.roles" :key="role" size="sm" variant="subtle">{{ role }}</UBadge>
            </div>
          </div>

          <form v-else class="space-y-3" @submit.prevent="saveProfile">
            <UAlert v-if="saveError" color="error" :title="saveError" />
            <UFormField label="First name">
              <UInput v-model="form.first_name" />
            </UFormField>
            <UFormField label="Last name">
              <UInput v-model="form.last_name" />
            </UFormField>
            <UFormField label="Email">
              <UInput v-model="form.email" type="email" />
            </UFormField>
            <UFormField label="Age">
              <UInput v-model="form.age" type="number" min="0" />
            </UFormField>
            <div class="flex gap-2 pt-1">
              <UButton type="submit" size="sm" :loading="saving">Save</UButton>
              <UButton size="sm" variant="ghost" @click="editing = false">Cancel</UButton>
            </div>
          </form>
        </UCard>

        <div class="lg:col-span-2">
          <h2 class="text-lg font-semibold mb-4">
            Available Services
          </h2>
          <div v-if="services.length === 0" class="text-gray-500 text-sm">
            No services available.
          </div>
          <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <UCard v-for="service in services" :key="service.slug">
              <template #header>
                <h3 class="font-medium">{{ service.label }}</h3>
              </template>
              <p class="text-sm text-gray-500">{{ service.slug }}</p>
            </UCard>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
