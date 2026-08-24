<script setup lang="ts">
import { roomLabel, useChat, type Room } from '~/composables/useChat'
import { extractMessage } from '~/composables/useTodos'

definePageMeta({ middleware: 'auth' })

const { fetchRooms, createGroup } = useChat()
const toast = useToast()

const rooms = ref<Room[]>([])
const pending = ref(true)
const creating = ref(false)
const newTitle = ref('')

async function load() {
  try {
    rooms.value = await fetchRooms()
  }
  catch (err) {
    toast.add({ title: 'Could not load chats', description: extractMessage(err), color: 'red' })
  }
  finally {
    pending.value = false
  }
}

async function create() {
  const title = newTitle.value.trim()
  if (!title) return
  creating.value = true
  try {
    const room = await createGroup(title)
    newTitle.value = ''
    await navigateTo(`/chat/${room.id}`)
  }
  catch (err) {
    toast.add({ title: 'Could not create room', description: extractMessage(err), color: 'red' })
  }
  finally {
    creating.value = false
  }
}

onMounted(load)
</script>

<template>
  <UContainer class="py-8">
    <div class="mb-6 flex items-center justify-between gap-4">
      <h1 class="text-2xl font-semibold">
        Chat
      </h1>
      <div class="flex gap-2">
        <UInput
          v-model="newTitle"
          placeholder="New room name"
          @keydown.enter="create"
        />
        <UButton
          icon="i-lucide-plus"
          :loading="creating"
          :disabled="!newTitle.trim()"
          @click="create"
        >
          Create
        </UButton>
      </div>
    </div>

    <div v-if="pending" class="space-y-2">
      <USkeleton v-for="i in 4" :key="i" class="h-12 w-full" />
    </div>

    <div
      v-else-if="!rooms.length"
      class="rounded-2xl border border-dashed border-gray-300 py-16 text-center dark:border-white/10"
    >
      <UIcon name="i-lucide-message-circle" class="mx-auto h-8 w-8 text-gray-300" />
      <p class="mt-3 text-sm text-gray-500">
        No conversations yet. Create a room to get started.
      </p>
    </div>

    <div v-else class="space-y-1">
      <ChatRoomListItem
        v-for="room in rooms"
        :key="room.id"
        :room="room"
        :active="false"
        :label="roomLabel(room)"
      />
    </div>
  </UContainer>
</template>
