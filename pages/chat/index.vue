<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import { roomLabel, useChat, type Room } from "~/composables/useChat";

definePageMeta({ middleware: "auth" });

const { fetchRooms, createGroup } = useChat();
const toast = useToast();

const rooms = ref<Room[]>([]);
const pending = ref(true);
const creating = ref(false);
const newTitle = ref("");
const showCreate = ref(false);

const totalUnread = computed(() =>
  rooms.value.reduce((n, r) => n + r.unread, 0),
);

async function load() {
  try {
    rooms.value = await fetchRooms();
  } catch (err) {
    toast.add({
      title: "Could not load chats",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    pending.value = false;
  }
}

async function create() {
  const title = newTitle.value.trim();
  if (!title) return;
  creating.value = true;
  try {
    const room = await createGroup(title);
    newTitle.value = "";
    showCreate.value = false;
    await navigateTo(`/chat/${room.id}`);
  } catch (err) {
    toast.add({
      title: "Could not create room",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    creating.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="mx-auto w-full max-w-3xl pb-8">
    <div class="mb-5 flex items-center gap-3">
      <h1 class="flex-1 text-2xl font-semibold">
        Chat
        <UBadge
          v-if="totalUnread"
          color="primary"
          variant="subtle"
          class="ml-1 align-middle"
        >
          {{ totalUnread }}
        </UBadge>
      </h1>
      <UButton icon="i-lucide-plus" @click="showCreate = true">
        <span class="hidden sm:inline">New room</span>
      </UButton>
    </div>

    <div v-if="pending" class="space-y-2">
      <USkeleton v-for="i in 4" :key="i" class="h-14 w-full" />
    </div>

    <div
      v-else-if="!rooms.length"
      class="rounded-2xl border border-dashed border-gray-300 py-16 text-center dark:border-white/10"
    >
      <UIcon
        name="i-lucide-message-circle"
        class="mx-auto h-8 w-8 text-gray-300"
      />
      <p class="mt-3 text-sm text-gray-500">No conversations yet.</p>
      <UButton variant="soft" class="mt-4" @click="showCreate = true">
        Create a room
      </UButton>
    </div>

    <div v-else class="space-y-1">
      <ChatRoomListItem
        v-for="room in rooms"
        :key="room.id"
        :room="room"
        :label="roomLabel(room)"
      />
    </div>

    <UModal v-model:open="showCreate" title="New room">
      <template #body>
        <div class="space-y-3">
          <UInput
            v-model="newTitle"
            placeholder="Room name"
            autofocus
            class="w-full"
            @keydown.enter="create"
          />
          <p class="text-xs text-gray-500">
            You can invite people once the room exists.
          </p>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton variant="ghost" color="neutral" @click="showCreate = false">
            Cancel
          </UButton>
          <UButton
            :loading="creating"
            :disabled="!newTitle.trim()"
            @click="create"
          >
            Create
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
