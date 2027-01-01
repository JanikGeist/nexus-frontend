<script setup lang="ts">
import type { Room } from "~/composables/useChat";

const props = defineProps<{ room: Room; label: string }>();

const icon = computed(() => {
  if (props.room.kind === "DM") return "i-lucide-user";
  // A linked room is another service's resource wearing a chat — worth showing
  // as distinct from a group someone opened here.
  if (props.room.kind === "LINKED") return "i-lucide-link";
  return "i-lucide-users";
});

const when = computed(() => {
  const d = new Date(props.room.updatedAt);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString([], { day: "2-digit", month: "short" });
});
</script>

<template>
  <NuxtLink
    :to="`/chat/${room.id}`"
    class="flex min-h-[3.5rem] items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-gray-100 dark:hover:bg-gray-800/60"
  >
    <div
      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800"
    >
      <UIcon :name="icon" class="h-4 w-4 text-gray-500" />
    </div>

    <div class="min-w-0 flex-1">
      <div class="truncate text-sm" :class="room.unread ? 'font-semibold' : ''">
        {{ label }}
      </div>
      <div class="text-xs text-gray-400">
        {{ when }}
      </div>
    </div>

    <ChatMemberFacepile
      :members="room.members"
      :total="room.memberCount"
      class="shrink-0"
    />

    <UBadge v-if="room.unread" color="primary" size="sm" class="shrink-0">
      {{ room.unread > 99 ? "99+" : room.unread }}
    </UBadge>
  </NuxtLink>
</template>
