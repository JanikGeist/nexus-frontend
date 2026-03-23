<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})

interface Role {
  id: number
  name: string
  description: string | null
}

const loading = ref(true)
const error = ref<string | null>(null)
const roles = ref<Role[]>([])

async function fetchRoles() {
  loading.value = true
  try {
    const data = await $fetch<{ roles: Role[] }>('/api/user/roles')
    roles.value = data.roles
  }
  catch (err: any) {
    error.value = err?.message ?? 'Failed to load roles'
  }
  finally {
    loading.value = false
  }
}

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'description', label: 'Description' },
]

onMounted(fetchRoles)
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">
        Roles
      </h1>
      <UButton to="/admin" variant="ghost" size="sm">
        Back to Admin
      </UButton>
    </div>

    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl" />
    </div>

    <UTable v-else :data="roles" :columns="columns">
      <template #name-cell="{ row }">
        <UBadge variant="subtle">
          {{ row.original.name }}
        </UBadge>
      </template>
      <template #description-cell="{ row }">
        {{ row.original.description ?? '-' }}
      </template>
    </UTable>
  </div>
</template>
