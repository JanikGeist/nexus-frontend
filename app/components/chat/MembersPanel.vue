<script setup lang="ts">
import type { Room, RoomMember } from "~/composables/useChat";

const props = defineProps<{
  room: Room;
  members: RoomMember[];
  /** This viewer's id, so their own row reads as "you" and can leave. */
  selfId: string;
  /** Whether this viewer may invite and remove. */
  canManage: boolean;
  busy?: boolean;
}>();

const emit = defineEmits<{
  invite: [{ username: string; canInvite: boolean }];
  setAccess: [{ userId: string; canInvite: boolean }];
  remove: [RoomMember];
  leave: [];
}>();

/** v-model:open, the Nuxt UI v3 slideover contract. */
const open = defineModel<boolean>("open", { default: false });

const username = ref("");
const asAdmin = ref(false);

/**
 * A linked room's roster belongs to whatever opened it, and a DM's is a fixed
 * pair. Neither can be edited here, so the panel shows who is present and says
 * why there is nothing to change, rather than offering controls that 400.
 */
const editable = computed(() => props.room.kind === "GROUP");

const explanation = computed(() => {
  if (props.room.kind === "DM")
    return "A direct message is just the two of you.";
  if (props.room.kind === "LINKED") {
    return `Members follow the ${props.room.sourceType ?? "resource"} this chat belongs to. Add someone there and they appear here.`;
  }
  return "";
});

const canLeave = computed(
  () =>
    editable.value &&
    props.room.createdBy !== props.selfId &&
    props.members.some((m) => m.userId === props.selfId),
);

function invite() {
  const name = username.value.trim();
  if (!name) return;
  emit("invite", { username: name, canInvite: asAdmin.value });
  username.value = "";
  asAdmin.value = false;
}

const isOwner = (member: RoomMember) => member.userId === props.room.createdBy;

function roleOf(member: RoomMember): string {
  if (isOwner(member)) return "Owner";
  if (member.admin) return "Can invite others";
  if (!member.write) return "Read only";
  return "Member";
}
</script>

<template>
  <USlideover
    v-model:open="open"
    title="Members"
    :description="`${members.length} in this room`"
  >
    <template #body>
      <div class="flex h-full flex-col gap-4">
        <div v-if="editable && canManage" class="space-y-2">
          <div class="flex gap-2">
            <UInput
              v-model="username"
              placeholder="Username to invite"
              icon="i-lucide-user-plus"
              class="flex-1"
              :disabled="busy"
              @keydown.enter="invite"
            />
            <UButton
              :loading="busy"
              :disabled="!username.trim()"
              @click="invite"
            >
              Invite
            </UButton>
          </div>
          <UCheckbox v-model="asAdmin" label="Can invite others" />
        </div>

        <p v-if="explanation" class="text-xs text-gray-500 dark:text-gray-400">
          {{ explanation }}
        </p>

        <div class="-mx-2 flex-1 space-y-0.5 overflow-y-auto">
          <div
            v-for="member in members"
            :key="member.userId"
            class="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-gray-50 dark:hover:bg-gray-800/60"
          >
            <UAvatar :alt="member.username ?? '?'" size="sm" />

            <div class="min-w-0 flex-1">
              <div class="truncate text-sm">
                {{ member.username ?? "Unknown" }}
                <span v-if="member.userId === selfId" class="text-gray-400"
                  >(you)</span
                >
              </div>
              <div class="text-[11px] text-gray-400">
                {{ roleOf(member) }}
              </div>
            </div>

            <!-- The owner's rights do not come from a share, so there is
                 nothing to toggle or revoke for them. -->
            <template
              v-if="
                editable &&
                canManage &&
                !isOwner(member) &&
                member.userId !== selfId
              "
            >
              <UTooltip
                :text="
                  member.admin
                    ? 'Revoke invite rights'
                    : 'Allow inviting others'
                "
              >
                <UButton
                  :icon="
                    member.admin ? 'i-lucide-shield-check' : 'i-lucide-shield'
                  "
                  :color="member.admin ? 'primary' : 'neutral'"
                  variant="ghost"
                  size="xs"
                  :disabled="busy"
                  @click="
                    emit('setAccess', {
                      userId: member.userId,
                      canInvite: !member.admin,
                    })
                  "
                />
              </UTooltip>
              <UTooltip text="Remove from room">
                <UButton
                  icon="i-lucide-user-minus"
                  color="error"
                  variant="ghost"
                  size="xs"
                  :disabled="busy"
                  @click="emit('remove', member)"
                />
              </UTooltip>
            </template>
          </div>
        </div>

        <UButton
          v-if="canLeave"
          icon="i-lucide-log-out"
          color="error"
          variant="soft"
          block
          :disabled="busy"
          @click="emit('leave')"
        >
          Leave room
        </UButton>
      </div>
    </template>
  </USlideover>
</template>
