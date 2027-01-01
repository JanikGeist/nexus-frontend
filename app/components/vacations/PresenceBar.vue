<script setup lang="ts">
/**
 * Who else has this trip open, as an overlapping avatar stack.
 *
 * Members carry no avatar image here — nexus-vacations knows usernames, not
 * profile pictures — so UAvatar falls back to initials, the same way the access
 * roster does.
 */
import type { PresenceMember } from "~/composables/useTripLive";
import { viewLabel } from "~/composables/useTripLive";

const props = defineProps<{
  members: PresenceMember[];
  currentUserId?: string;
  /** False while reconnecting; the stack dims rather than emptying. */
  connected?: boolean;
  /** True once the live channel gave up — the page is no longer live. */
  lost?: boolean;
}>();

const MAX_SHOWN = 4;

// This viewer first, then everyone else by how long they have been here, so
// the order does not shuffle every time someone opens a proposal.
const ordered = computed(() =>
  [...props.members].sort((a, b) => {
    const self =
      Number(b.userId === props.currentUserId) -
      Number(a.userId === props.currentUserId);
    return self !== 0 ? self : a.since - b.since;
  }),
);

const shown = computed(() => ordered.value.slice(0, MAX_SHOWN));
const overflow = computed(() => Math.max(0, ordered.value.length - MAX_SHOWN));

function tooltip(member: PresenceMember): string {
  const who =
    member.userId === props.currentUserId
      ? `${member.username} (you)`
      : member.username;
  return `${who} — ${viewLabel(member)}`;
}
</script>

<template>
  <div class="flex items-center gap-2">
    <UTooltip v-if="lost" text="Live updates stopped — reload to catch up">
      <UIcon name="i-lucide-wifi-off" class="text-gray-400" />
    </UTooltip>

    <div
      v-if="shown.length"
      class="flex items-center -space-x-2 transition-opacity"
      :class="connected ? '' : 'opacity-50'"
    >
      <UTooltip
        v-for="member in shown"
        :key="member.userId"
        :text="tooltip(member)"
      >
        <UAvatar
          :alt="member.username"
          size="xs"
          class="ring-2 ring-white dark:ring-gray-900"
        />
      </UTooltip>
      <UTooltip
        v-if="overflow"
        :text="
          ordered
            .slice(MAX_SHOWN)
            .map((m) => m.username)
            .join(', ')
        "
      >
        <UAvatar
          :text="`+${overflow}`"
          size="xs"
          class="ring-2 ring-white dark:ring-gray-900"
        />
      </UTooltip>
    </div>
  </div>
</template>
