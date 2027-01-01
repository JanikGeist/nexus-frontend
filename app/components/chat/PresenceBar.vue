<script setup lang="ts">
import type { PresenceMember } from "~/composables/useRealtime";

defineProps<{ members: PresenceMember[] }>();

function initials(name: string): string {
  return name.slice(0, 2).toUpperCase();
}
</script>

<template>
  <div v-if="members.length" class="flex items-center gap-1">
    <div class="flex -space-x-1.5">
      <div
        v-for="m in members.slice(0, 4)"
        :key="m.userId"
        :title="m.username"
        class="flex h-6 w-6 items-center justify-center rounded-full bg-primary-100 text-[10px] font-semibold text-primary-700 ring-2 ring-white dark:bg-primary-900 dark:text-primary-200 dark:ring-gray-900"
      >
        {{ initials(m.username) }}
      </div>
    </div>
    <span v-if="members.length > 4" class="text-xs text-gray-400">
      +{{ members.length - 4 }}
    </span>
  </div>
</template>
