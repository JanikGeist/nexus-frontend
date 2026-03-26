<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})

interface Role {
  id: string
  name: string
  description: string | null
}

interface HierarchyEntry {
  id: number
  parentRole: string
  childRole: string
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

// --- Role Hierarchy ---
const hierarchyLoading = ref(true)
const hierarchyError = ref<string | null>(null)
const hierarchyEntries = ref<HierarchyEntry[]>([])

async function fetchHierarchy() {
  hierarchyLoading.value = true
  hierarchyError.value = null
  try {
    const data = await $fetch<{ entries: HierarchyEntry[] }>('/api/auth/role-hierarchy')
    hierarchyEntries.value = data.entries
  }
  catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    hierarchyError.value = e?.data?.error ?? e?.message ?? 'Failed to load hierarchy'
  }
  finally {
    hierarchyLoading.value = false
  }
}

const showHierarchyModal = ref(false)
const hierarchySaving = ref(false)
const hierarchyForm = ref({ parentRole: '', childRole: '' })

const roleNames = computed(() => roles.value.map(r => r.name))

function openAddRule() {
  hierarchyForm.value = { parentRole: '', childRole: '' }
  showHierarchyModal.value = true
}

async function createHierarchyEntry() {
  hierarchySaving.value = true
  hierarchyError.value = null
  try {
    await $fetch('/api/auth/role-hierarchy', {
      method: 'POST',
      body: {
        parentRole: hierarchyForm.value.parentRole,
        childRole: hierarchyForm.value.childRole,
      },
    })
    toast.add({ title: 'Hierarchy rule added', color: 'success' })
    showHierarchyModal.value = false
    await fetchHierarchy()
  }
  catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    hierarchyError.value = e?.data?.error ?? e?.message ?? 'Failed to add rule'
  }
  finally {
    hierarchySaving.value = false
  }
}

async function deleteHierarchyEntry(entry: HierarchyEntry) {
  if (!confirm(`Remove rule "${entry.parentRole} → ${entry.childRole}"?`)) return
  try {
    await $fetch(`/api/auth/role-hierarchy/${entry.id}`, { method: 'DELETE' })
    toast.add({ title: 'Rule removed', color: 'success' })
    await fetchHierarchy()
  }
  catch (err: unknown) {
    toast.add({ title: (err as { data?: { error?: string } })?.data?.error ?? 'Failed to remove rule', color: 'error' })
  }
}

const hierarchyColumns = [
  { accessorKey: 'parentRole', header: 'Role' },
  { id: 'arrow', header: '' },
  { accessorKey: 'childRole', header: 'Implies' },
  { id: 'actions', header: '' },
]

onMounted(() => {
  fetchRoles()
  fetchHierarchy()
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

    <!-- Role Hierarchy -->
    <div>
      <div class="flex items-center justify-between mb-6">
        <div>
          <h2 class="text-xl font-bold">
            Role Hierarchy
          </h2>
          <p class="text-sm text-gray-500 mt-0.5">
            When a user has the left role, they automatically receive the right role in their JWT.
          </p>
        </div>
        <UButton size="sm" @click="openAddRule">
          Add Rule
        </UButton>
      </div>

      <UAlert v-if="hierarchyError" color="error" :title="hierarchyError" class="mb-4" />

      <UTable :data="hierarchyEntries" :columns="hierarchyColumns" :loading="hierarchyLoading">
        <template #parentRole-cell="{ row }">
          <UBadge variant="subtle" color="primary">
            {{ row.original.parentRole }}
          </UBadge>
        </template>
        <template #arrow-cell>
          <UIcon name="i-lucide-arrow-right" class="text-gray-400" />
        </template>
        <template #childRole-cell="{ row }">
          <UBadge variant="subtle">
            {{ row.original.childRole }}
          </UBadge>
        </template>
        <template #actions-cell="{ row }">
          <div class="flex justify-end">
            <UButton size="xs" variant="ghost" color="error" @click="deleteHierarchyEntry(row.original)">
              Remove
            </UButton>
          </div>
        </template>
      </UTable>
    </div>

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

    <!-- Add Hierarchy Rule Modal -->
    <UModal v-model:open="showHierarchyModal" title="Add Hierarchy Rule" description="Define which role implies another">
      <template #body>
        <form class="space-y-4" @submit.prevent="createHierarchyEntry">
          <UAlert v-if="hierarchyError" color="error" :title="hierarchyError" />
          <UFormField label="Role (parent)" required hint="Having this role...">
            <USelect
              v-model="hierarchyForm.parentRole"
              :items="roleNames"
              required
              placeholder="Select role"
            />
          </UFormField>
          <UFormField label="Implies (child)" required hint="...also grants this role">
            <USelect
              v-model="hierarchyForm.childRole"
              :items="roleNames"
              required
              placeholder="Select role"
            />
          </UFormField>
          <div class="flex justify-end gap-2 pt-2">
            <UButton variant="ghost" @click="showHierarchyModal = false">
              Cancel
            </UButton>
            <UButton type="submit" :loading="hierarchySaving">
              Add Rule
            </UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
