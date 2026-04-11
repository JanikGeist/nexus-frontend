<script setup lang="ts">
import {
  createShare,
  createLink,
  errorMessage,
} from '~/composables/useSharing'

const props = defineProps<{
  open: boolean
  resourceType: 'file' | 'folder'
  resourceId: string
  resourceName: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const toast = useToast()

// ── Tabs ──────────────────────────────────────────────────────────────────────

const activeTab = ref('people')

const tabItems = [
  { label: 'People', value: 'people', icon: 'i-lucide-users' },
  { label: 'Link', value: 'link', icon: 'i-lucide-link' },
]

// ── Shares (People tab) ───────────────────────────────────────────────────────

const usernameInput = ref('')
const newPerms = ref({ write: false, delete: false, modify: false })
const newExpiry = ref('')
const sharing = ref(false)

async function addShare() {
  const username = usernameInput.value.trim()
  if (!username) return
  sharing.value = true
  try {
    await createShare(
      props.resourceType,
      props.resourceId,
      username,
      newPerms.value,
      newExpiry.value || null,
    )
    toast.add({ title: `Shared with ${username}`, color: 'success' })
    usernameInput.value = ''
    newPerms.value = { write: false, delete: false, modify: false }
    newExpiry.value = ''
  }
  catch (err: unknown) {
    toast.add({ title: 'Share failed', description: errorMessage(err), color: 'error' })
  }
  finally {
    sharing.value = false
  }
}

// ── Links (Link tab) ──────────────────────────────────────────────────────────

const linkPerms = ref({ write: false, delete: false, modify: false })
const linkExpiry = ref('')
const creating = ref(false)

async function handleCreateLink() {
  creating.value = true
  try {
    const newLink = await createLink(
      props.resourceType,
      props.resourceId,
      linkPerms.value,
      linkExpiry.value || null,
    )
    linkPerms.value = { write: false, delete: false, modify: false }
    linkExpiry.value = ''
    const base = import.meta.client ? window.location.origin : ''
    const url = `${base}/share/${newLink.token}`
    await navigator.clipboard.writeText(url).catch(() => {})
    toast.add({ title: 'Public link created and copied', color: 'success' })
  }
  catch (err: unknown) {
    toast.add({ title: 'Create failed', description: errorMessage(err), color: 'error' })
  }
  finally {
    creating.value = false
  }
}

// ── Lifecycle ─────────────────────────────────────────────────────────────────

watch(() => props.open, (open) => {
  if (open) {
    activeTab.value = 'people'
    usernameInput.value = ''
    newPerms.value = { write: false, delete: false, modify: false }
    newExpiry.value = ''
    linkPerms.value = { write: false, delete: false, modify: false }
    linkExpiry.value = ''
  }
})
</script>

<template>
  <UModal
    :open="open"
    :title="`Share '${resourceName}'`"
    :ui="{ width: 'sm:max-w-lg' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <!-- Tabs -->
      <UTabs
        v-model="activeTab"
        :items="tabItems"
        :content="false"
        class="mb-4"
      />

      <!-- ── People Tab ── -->
      <div v-if="activeTab === 'people'" class="space-y-4">
        <p class="text-xs text-gray-500 dark:text-gray-400">
          Enter the exact username of the person you want to share with.
        </p>
        <div class="flex gap-2">
          <UInput
            v-model="usernameInput"
            placeholder="Username"
            class="flex-1"
            :disabled="sharing"
            @keydown.enter="addShare"
          />
          <UButton
            :loading="sharing"
            :disabled="!usernameInput.trim()"
            @click="addShare"
          >
            Share
          </UButton>
        </div>
        <div class="flex flex-wrap gap-4 text-sm">
          <UCheckbox :model-value="true" label="Read" disabled />
          <UCheckbox v-model="newPerms.write" label="Write" />
          <UCheckbox v-model="newPerms.modify" label="Modify" />
          <UCheckbox v-model="newPerms.delete" label="Delete" />
        </div>
        <div>
          <label class="block text-xs text-gray-500 mb-1">Expiry (optional)</label>
          <UInput v-model="newExpiry" type="datetime-local" size="sm" />
        </div>
        <p class="text-xs text-gray-400">
          Manage existing shares under <strong>My Shares</strong>.
        </p>
      </div>

      <!-- ── Link Tab ── -->
      <div v-else class="space-y-4">
        <div class="flex flex-wrap gap-4 text-sm">
          <UCheckbox :model-value="true" label="Read" disabled />
          <UCheckbox v-model="linkPerms.write" label="Write" />
          <UCheckbox v-model="linkPerms.modify" label="Modify" />
          <UCheckbox v-model="linkPerms.delete" label="Delete" />
        </div>
        <div>
          <label class="block text-xs text-gray-500 mb-1">Expiry (optional)</label>
          <UInput v-model="linkExpiry" type="datetime-local" size="sm" />
        </div>
        <UButton
          size="sm"
          :loading="creating"
          icon="i-lucide-link"
          @click="handleCreateLink"
        >
          Generate link
        </UButton>
        <p class="text-xs text-gray-400">
          Manage existing links under <strong>My Shares</strong>.
        </p>
      </div>
    </template>
  </UModal>
</template>
