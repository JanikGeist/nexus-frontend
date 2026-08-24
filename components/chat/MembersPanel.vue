<script setup lang="ts">
import type { Room, RoomMember } from '~/composables/useChat'

const props = defineProps<{
  open: boolean
  room: Room
  members: RoomMember[]
  /** This viewer's id, so their own row reads as "You" and can leave. */
  selfId: string
  /** Whether this viewer may invite and remove. */
  canManage: boolean
  busy?: boolean
}>()

const emit = defineEmits<{
  'update:open': [boolean]
  invite: [{ username: string, canInvite: boolean }]
  setAccess: [{ userId: string, canInvite: boolean }]
  remove: [RoomMember]
  leave: []
}>()

const username = ref('')
const asAdmin = ref(false)

/**
 * A linked room's roster belongs to whatever opened it, and a DM's is a fixed
 * pair. Neither can be edited here, so the panel shows who is present and
 * explains why there is nothing to change.
 */
const editable = computed(() => props.room.kind === 'GROUP')

const explanation = computed(() => {
  if (props.room.kind === 'DM') return 'A direct message is just the two of you.'
  if (props.room.kind === 'LINKED') {
    return `Members follow the ${props.room.sourceType ?? 'linked'} this chat belongs to. Add someone there and they appear here.`
  }
  return ''
})

function invite() {
  const name = username.value.trim()
  if (!name) return
  emit('invite', { username: name, canInvite: asAdmin.value })
  username.value = ''
  asAdmin.value = false
}

function isOwner(member: RoomMember): boolean {
  return member.userId === props.room.createdBy
}
</script>

<template>
  <USlideover :model-value="open" @update:model-value="emit('update:open', $event)">
    <div class="flex h-full flex-col p-5">
      <div class="mb-4 flex items-center justify-between">
        <h2 class="text-base font-semibold">
          Members
        </h2>
        <UButton
          icon="i-lucide-x"
          variant="ghost"
          color="gray"
          size="sm"
          @click="emit('update:open', false)"
        />
      </div>

      <div v-if="editable && canManage" class="mb-4 space-y-2">
        <div class="flex gap-2">
          <UInput
            v-model="username"
            placeholder="Username to invite"
            class="flex-1"
            :disabled="busy"
            @keydown.enter="invite"
          />
          <UButton
            icon="i-lucide-user-plus"
            :loading="busy"
            :disabled="!username.trim()"
            @click="invite"
          >
            Invite
          </UButton>
        </div>
        <UCheckbox v-model="asAdmin" label="Can invite others" />
      </div>

      <p v-if="explanation" class="mb-4 text-xs text-gray-500 dark:text-gray-400">
        {{ explanation }}
      </p>

      <div class="flex-1 space-y-1 overflow-y-auto">
        <div
          v-for="member in members"
          :key="member.userId"
          class="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-gray-50 dark:hover:bg-gray-800/60"
        >
          <div
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-100 text-[10px] font-semibold text-primary-700 dark:bg-primary-900 dark:text-primary-200"
          >
            {{ (member.username ?? '?').slice(0, 2).toUpperCase() }}
          </div>

          <div class="min-w-0 flex-1">
            <div class="truncate text-sm">
              {{ member.username ?? 'Unknown' }}
              <span v-if="member.userId === selfId" class="text-gray-400">(you)</span>
            </div>
            <div class="text-[11px] text-gray-400">
              <span v-if="isOwner(member)">Owner</span>
              <span v-else-if="member.admin">Can invite others</span>
              <span v-else-if="!member.write">Read only</span>
              <span v-else>Member</span>
            </div>
          </div>

          <!-- The owner's rights do not come from a share, so there is nothing
               to toggle or revoke for them. -->
          <template v-if="editable && canManage && !isOwner(member) && member.userId !== selfId">
            <UButton
              :icon="member.admin ? 'i-lucide-shield-check' : 'i-lucide-shield'"
              :color="member.admin ? 'primary' : 'gray'"
              variant="ghost"
              size="xs"
              :title="member.admin ? 'Revoke invite rights' : 'Allow inviting others'"
              :disabled="busy"
              @click="emit('setAccess', { userId: member.userId, canInvite: !member.admin })"
            />
            <UButton
              icon="i-lucide-user-minus"
              color="red"
              variant="ghost"
              size="xs"
              title="Remove from room"
              :disabled="busy"
              @click="emit('remove', member)"
            />
          </template>
        </div>
      </div>

      <UButton
        v-if="editable && members.some(m => m.userId === selfId) && room.createdBy !== selfId"
        icon="i-lucide-log-out"
        color="red"
        variant="soft"
        block
        class="mt-4"
        :disabled="busy"
        @click="emit('leave')"
      >
        Leave room
      </UButton>
    </div>
  </USlideover>
</template>
