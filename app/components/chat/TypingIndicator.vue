<script setup lang="ts">
import type { PresenceMember } from "~/composables/useRealtime";

const props = defineProps<{ members: PresenceMember[] }>();

const label = computed(() => {
  const names = props.members.map((m) => m.username);
  if (names.length === 0) return "";
  if (names.length === 1) return `${names[0]} is typing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing`;
  return `${names.length} people are typing`;
});
</script>

<template>
  <!-- Reserves its line whether or not anyone is typing, so the transcript
       above does not jump every time someone starts and stops. -->
  <div class="h-5 px-1 text-xs text-gray-500 dark:text-gray-400">
    <Transition
      enter-active-class="transition duration-150"
      enter-from-class="opacity-0"
      leave-active-class="transition duration-150"
      leave-to-class="opacity-0"
    >
      <span v-if="label" class="flex items-center gap-1.5">
        <span class="flex gap-0.5">
          <span
            v-for="i in 3"
            :key="i"
            class="h-1 w-1 animate-bounce rounded-full bg-gray-400"
            :style="{ animationDelay: `${(i - 1) * 120}ms` }"
          />
        </span>
        {{ label }}
      </span>
    </Transition>
  </div>
</template>
