<script setup lang="ts">
import type { Room } from '~/composables/useChat'

const props = defineProps<{ room: Room; active: boolean; label: string }>()

const icon = computed(() => {
  if (props.room.kind === 'DM') return 'i-lucide-user'
  // A linked room is somebody else's resource wearing a chat — worth showing as
  // distinct from a group somebody opened here.
  if (props.room.kind === 'LINKED') return 'i-lucide-link'
  return 'i-lucide-users'
})
</script>

<template>
  <NuxtLink
    :to="`/chat/${room.id}`"
    class="flex items-center gap-2.5 rounded-xl px-3 py-2.5 transition"
    :class="active
      ? 'bg-primary-50 dark:bg-primary-950/40'
      : 'hover:bg-gray-100 dark:hover:bg-gray-800/60'"
  >
    <UIcon :name="icon" class="h-4 w-4 shrink-0 text-gray-400" />
    <span class="flex-1 truncate text-sm" :class="room.unread ? 'font-semibold' : ''">
      {{ label }}
    </span>
    <span
      v-if="room.unread"
      class="shrink-0 rounded-full bg-primary-500 px-1.5 py-0.5 text-[10px] font-semibold text-white"
    >
      {{ room.unread > 99 ? '99+' : room.unread }}
    </span>
  </NuxtLink>
</template>
