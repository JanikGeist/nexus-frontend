<script setup lang="ts">
import type { RoomMember } from "~/composables/useChat";

const props = withDefaults(
  defineProps<{
    members: RoomMember[];
    /** Everyone in the room, which `members` only carries the head of. */
    total: number;
    max?: number;
  }>(),
  { max: 5 },
);

const shown = computed(() => props.members.slice(0, props.max));
const overflow = computed(() => Math.max(0, props.total - shown.value.length));

/**
 * A stable colour per person, so the same face keeps the same tint across rooms
 * and the pile reads as distinct people rather than a row of identical discs.
 */
const TINTS = [
  "bg-rose-500",
  "bg-orange-500",
  "bg-amber-500",
  "bg-lime-500",
  "bg-emerald-500",
  "bg-teal-500",
  "bg-sky-500",
  "bg-indigo-500",
  "bg-violet-500",
  "bg-fuchsia-500",
];

function tint(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++)
    hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  return TINTS[Math.abs(hash) % TINTS.length]!;
}

function initials(member: RoomMember): string {
  return (member.username ?? "?").slice(0, 2).toUpperCase();
}

/**
 * The pile trails off toward the back.
 *
 * The faces are ordered, not ranked, so a flat row would invite reading the
 * last one as meaning something. Fading the tail says "and more of the same",
 * which is what it is.
 */
function fade(index: number): string {
  if (index === 0) return "opacity-100";
  if (index === 1) return "opacity-90";
  if (index === 2) return "opacity-75";
  if (index === 3) return "opacity-60";
  return "opacity-45";
}
</script>

<template>
  <div v-if="shown.length" class="flex items-center">
    <div class="flex -space-x-2">
      <div
        v-for="(member, index) in shown"
        :key="member.userId"
        :title="member.username ?? 'Unknown'"
        :style="{ zIndex: shown.length - index }"
        class="flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-semibold text-white ring-2 ring-white transition dark:ring-gray-900"
        :class="[tint(member.userId), fade(index)]"
      >
        {{ initials(member) }}
      </div>
    </div>

    <span v-if="overflow" class="ml-1.5 text-[11px] tabular-nums text-gray-400">
      +{{ overflow }}
    </span>
  </div>
</template>
