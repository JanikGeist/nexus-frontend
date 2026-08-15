<script setup lang="ts">
import type { TripMember } from '~/composables/useVacations'
import { useVacations } from '~/composables/useVacations'
import { createShare, errorMessage } from '~/composables/useSharing'

const props = defineProps<{
  open: boolean
  tripId: string
  tripName: string
  isOwner?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'changed': []
}>()

const { listAccess, revokeAccess } = useVacations()
const toast = useToast()

const members = ref<TripMember[]>([])
const loading = ref(false)
const username = ref('')
const canPropose = ref(true)
const inviting = ref(false)
const revokingId = ref<string | null>(null)

async function load() {
  loading.value = true
  try {
    members.value = await listAccess(props.tripId)
  }
  catch (err: unknown) {
    toast.add({ title: 'Could not load access list', description: errorMessage(err), color: 'error' })
  }
  finally {
    loading.value = false
  }
}

watch(() => props.open, (open) => {
  if (open) {
    username.value = ''
    canPropose.value = true
    load()
  }
})

// Inviting is a direct nexus-sharing call — nexus-vacations has no invite
// endpoint, it only ever reads the resulting roster back.
async function invite() {
  const name = username.value.trim()
  if (!name) return
  inviting.value = true
  try {
    await createShare('trip', props.tripId, name, { write: canPropose.value })
    toast.add({ title: `${props.tripName} shared with ${name}`, color: 'success' })
    username.value = ''
    await load()
    emit('changed')
  }
  catch (err: unknown) {
    toast.add({ title: 'Could not share trip', description: errorMessage(err), color: 'error' })
  }
  finally {
    inviting.value = false
  }
}

async function revoke(member: TripMember) {
  revokingId.value = member.shareId
  try {
    await revokeAccess(props.tripId, member.shareId)
    toast.add({ title: `Removed ${member.username}`, color: 'success' })
    await load()
    emit('changed')
  }
  catch (err: unknown) {
    toast.add({ title: 'Could not remove access', description: errorMessage(err), color: 'error' })
  }
  finally {
    revokingId.value = null
  }
}
</script>

<template>
  <UModal
    :open="open"
    title="Who has access"
    :description="isOwner ? 'Invite people and manage their access.' : 'Everyone on this trip.'"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="space-y-5">
        <div v-if="isOwner" class="space-y-3">
          <UFormField label="Invite by username">
            <div class="flex gap-2">
              <UInput
                v-model="username"
                placeholder="username"
                class="flex-1"
                @keydown.enter="invite"
              />
              <UButton :loading="inviting" :disabled="!username.trim()" @click="invite">
                Invite
              </UButton>
            </div>
          </UFormField>
          <UCheckbox
            v-model="canPropose"
            label="Can propose and vote"
            help="Uncheck to give view-only access — they can still read and comment."
          />
        </div>

        <USeparator v-if="isOwner" />

        <div>
          <div v-if="loading" class="flex justify-center py-6">
            <UIcon name="i-lucide-loader-circle" class="animate-spin text-xl text-gray-400" />
          </div>

          <p v-else-if="members.length === 0" class="text-sm text-gray-500 py-4 text-center">
            Nobody else has access yet.
          </p>

          <ul v-else class="divide-y divide-gray-100 dark:divide-gray-800">
            <li
              v-for="member in members"
              :key="member.shareId"
              class="flex items-center gap-3 py-2.5"
            >
              <UAvatar :alt="member.username" size="xs" />
              <div class="flex-1 min-w-0">
                <p class="text-sm font-medium truncate">
                  {{ member.username }}
                </p>
                <p class="text-xs text-gray-500">
                  {{ member.write ? 'Can propose and vote' : 'View only' }}
                </p>
              </div>
              <UButton
                v-if="isOwner"
                icon="i-lucide-user-minus"
                color="error"
                variant="ghost"
                size="xs"
                aria-label="Remove access"
                :loading="revokingId === member.shareId"
                @click="revoke(member)"
              />
            </li>
          </ul>
        </div>
      </div>
    </template>
  </UModal>
</template>
