<script setup lang="ts">
/**
 * The trip's chat, in a drawer beside the map.
 *
 * A thin host around ChatRoomPanel: the roster, the transcript and the live
 * wiring all live there, and the same component backs /chat/[id]. What this
 * adds is the drawer, and the decision that losing access closes the drawer
 * rather than navigating away — the trip page underneath is still worth
 * looking at.
 */
defineProps<{
  open: boolean;
  roomId: string;
  tripName: string;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
}>();
</script>

<template>
  <USlideover
    :open="open"
    :title="`${tripName} · Chat`"
    description="Everyone on this trip can read and write here."
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <!-- v-if rather than v-show: the panel subscribes to the room's topic and
           marks messages read when it mounts, and neither should happen behind
           a closed drawer. -->
      <div class="flex flex-col h-full">
        <ChatRoomPanel
          v-if="open"
          :room-id="roomId"
          @revoked="emit('update:open', false)"
        />
      </div>
    </template>
  </USlideover>
</template>
