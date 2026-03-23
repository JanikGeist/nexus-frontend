<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})

interface ServiceEntryFull {
  id: number
  slug: string
  label: string
  min_role: string
  created_at: string
}

const toast = useToast()
const loading = ref(true)
const error = ref<string | null>(null)
const entries = ref<ServiceEntryFull[]>([])

const showCreateModal = ref(false)
const editingEntry = ref<ServiceEntryFull | null>(null)
const saving = ref(false)

const form = ref({ slug: '', label: '', min_role: 'ROLE_USER' })

function resetForm() {
  form.value = { slug: '', label: '', min_role: 'ROLE_USER' }
}

async function fetchEntries() {
  loading.value = true
  error.value = null
  try {
    const data = await $fetch<{ service_entries: ServiceEntryFull[] }>('/api/user/service-entries')
    entries.value = data.service_entries
  }
  catch (err: any) {
    error.value = err?.message ?? 'Failed to load service entries'
  }
  finally {
    loading.value = false
  }
}

function openCreate() {
  resetForm()
  editingEntry.value = null
  showCreateModal.value = true
}

function openEdit(entry: ServiceEntryFull) {
  form.value = { slug: entry.slug, label: entry.label, min_role: entry.min_role }
  editingEntry.value = entry
  showCreateModal.value = true
}

async function saveEntry() {
  saving.value = true
  try {
    if (editingEntry.value) {
      await $fetch(`/api/user/service-entries/${editingEntry.value.id}`, {
        method: 'PUT',
        body: form.value,
      })
      toast.add({ title: 'Service entry updated', color: 'success' })
    }
    else {
      await $fetch('/api/user/service-entries', {
        method: 'POST',
        body: form.value,
      })
      toast.add({ title: 'Service entry created', color: 'success' })
    }
    showCreateModal.value = false
    await fetchEntries()
  }
  catch (err: any) {
    error.value = err?.message ?? 'Failed to save'
  }
  finally {
    saving.value = false
  }
}

async function deleteEntry(entry: ServiceEntryFull) {
  if (!confirm(`Delete "${entry.label}"?`)) return
  try {
    await $fetch(`/api/user/service-entries/${entry.id}`, { method: 'DELETE' })
    toast.add({ title: 'Service entry deleted', color: 'success' })
    await fetchEntries()
  }
  catch (err: any) {
    error.value = err?.message ?? 'Failed to delete'
  }
}

const columns = [
  { key: 'slug', label: 'Slug' },
  { key: 'label', label: 'Label' },
  { key: 'min_role', label: 'Min Role' },
  { key: 'actions', label: '' },
]

onMounted(fetchEntries)
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">
        Service Entries
      </h1>
      <div class="flex gap-2">
        <UButton @click="openCreate">
          New Entry
        </UButton>
        <UButton to="/admin" variant="ghost" size="sm">
          Back to Admin
        </UButton>
      </div>
    </div>

    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl" />
    </div>

    <UTable v-else :data="entries" :columns="columns">
      <template #min_role-cell="{ row }">
        <UBadge size="sm" variant="subtle">
          {{ row.original.min_role }}
        </UBadge>
      </template>
      <template #actions-cell="{ row }">
        <div class="flex gap-1">
          <UButton size="xs" variant="ghost" @click="openEdit(row.original)">
            Edit
          </UButton>
          <UButton size="xs" variant="ghost" color="error" @click="deleteEntry(row.original)">
            Delete
          </UButton>
        </div>
      </template>
    </UTable>

    <UModal v-model:open="showCreateModal">
      <template #header>
        <h3 class="font-semibold">
          {{ editingEntry ? 'Edit' : 'New' }} Service Entry
        </h3>
      </template>
      <template #body>
        <form @submit.prevent="saveEntry">
          <div class="space-y-4">
            <UFormField label="Slug">
              <UInput v-model="form.slug" required placeholder="my-service" />
            </UFormField>
            <UFormField label="Label">
              <UInput v-model="form.label" required placeholder="My Service" />
            </UFormField>
            <UFormField label="Minimum Role">
              <UInput v-model="form.min_role" required placeholder="ROLE_USER" />
            </UFormField>
            <div class="flex gap-2 pt-2">
              <UButton type="submit" :loading="saving">
                {{ editingEntry ? 'Update' : 'Create' }}
              </UButton>
              <UButton variant="ghost" @click="showCreateModal = false">
                Cancel
              </UButton>
            </div>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>
