<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})

interface Role {
  id: string
  name: string
  description: string | null
}

// --- Roles ---
const loading = ref(true)
const error = ref<string | null>(null)
const roles = ref<Role[]>([])

async function fetchRoles() {
  loading.value = true
  error.value = null
  try {
    const data = await $fetch<{ roles: Role[] }>('/api/user/roles')
    roles.value = data.roles
  }
  catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    error.value = e?.data?.error ?? e?.message ?? 'Failed to load roles'
  }
  finally {
    loading.value = false
  }
}

const roleColumns = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'description', header: 'Description' },
]

onMounted(() => {
  fetchRoles()
})
</script>

<template>
  <div class="space-y-10">
    <!-- Roles -->
    <div>
      <div class="flex items-center justify-between mb-6">
        <h1 class="text-2xl font-bold">
          Roles
        </h1>
        <UButton to="/admin" variant="ghost" size="sm">
          Back to Admin
        </UButton>
      </div>

      <UAlert
        icon="i-lucide-info"
        color="neutral"
        variant="subtle"
        title="Roles are managed in Keycloak"
        description="Create, delete or nest roles in the Keycloak admin console (realm nexus → Realm roles). Assign them to users on the Users page."
        class="mb-4"
      />

      <UAlert v-if="error" color="error" :title="error" class="mb-4" />

      <UTable :data="roles" :columns="roleColumns" :loading="loading">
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
  </div>
</template>
