<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})

interface Role {
  id: string
  name: string
  description: string | null
}

const toast = useToast()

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

const showCreateModal = ref(false)
const saving = ref(false)
const form = ref({ name: '', description: '' })

function openCreate() {
  form.value = { name: '', description: '' }
  showCreateModal.value = true
}

async function createRole() {
  saving.value = true
  error.value = null
  try {
    await $fetch('/api/user/roles', {
      method: 'POST',
      body: {
        name: form.value.name,
        description: form.value.description || undefined,
      },
    })
    toast.add({ title: 'Role created', color: 'success' })
    showCreateModal.value = false
    await fetchRoles()
  }
  catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    error.value = e?.data?.error ?? e?.message ?? 'Failed to create role'
  }
  finally {
    saving.value = false
  }
}

async function deleteRole(role: Role) {
  if (!confirm(`Delete role "${role.name}"? Users with this role will lose it.`)) return
  try {
    await $fetch(`/api/user/roles/${encodeURIComponent(role.name)}`, { method: 'DELETE' })
    toast.add({ title: 'Role deleted', color: 'success' })
    await fetchRoles()
  }
  catch (err: unknown) {
    toast.add({ title: (err as { data?: { error?: string } })?.data?.error ?? 'Failed to delete role', color: 'error' })
  }
}

const roleColumns = [
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'description', header: 'Description' },
  { id: 'actions', header: '' },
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
        <div class="flex gap-2">
          <UButton size="sm" @click="openCreate">
            New Role
          </UButton>
          <UButton to="/admin" variant="ghost" size="sm">
            Back to Admin
          </UButton>
        </div>
      </div>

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
        <template #actions-cell="{ row }">
          <div class="flex justify-end">
            <UButton size="xs" variant="ghost" color="error" @click="deleteRole(row.original)">
              Delete
            </UButton>
          </div>
        </template>
      </UTable>
    </div>

    <!-- Role hierarchy is managed in Keycloak via composite roles
         (Realm roles -> role -> Associated roles). -->

    <!-- Create Role Modal -->
    <UModal v-model:open="showCreateModal" title="New Role" description="Create a new application role">
      <template #body>
        <form class="space-y-4" @submit.prevent="createRole">
          <UAlert v-if="error" color="error" :title="error" />
          <UFormField label="Name" required>
            <UInput v-model="form.name" required placeholder="ROLE_EXAMPLE" />
          </UFormField>
          <UFormField label="Description">
            <UInput v-model="form.description" placeholder="Optional description" />
          </UFormField>
          <div class="flex justify-end gap-2 pt-2">
            <UButton variant="ghost" @click="showCreateModal = false">
              Cancel
            </UButton>
            <UButton type="submit" :loading="saving">
              Create
            </UButton>
          </div>
        </form>
      </template>
    </UModal>

  </div>
</template>
