<script setup lang="ts">
import { isBulkApproval, toolName } from "~/utils/aiApproval";
// What waits for the user's OK. The list itself is kept current by the parent
// (polling plus the realtime topic), so this page only renders it.
const { approvals } = useConnectedAiState();
</script>

<template>
  <div class="max-w-3xl">
    <UCard>
      <template #header>
        <h2 class="text-base font-semibold">Waiting for your OK</h2>
      </template>

      <div
        v-if="approvals.length === 0"
        class="flex items-start gap-3 text-sm text-gray-500 dark:text-gray-400"
      >
        <UIcon
          name="i-lucide-shield-check"
          class="w-5 h-5 shrink-0 text-gray-400"
        />
        <p>
          Nothing waits for your OK. When an agent wants to do something
          sensitive, like deleting, it shows up here and you get a notification.
        </p>
      </div>

      <ul v-else class="divide-y divide-gray-200 dark:divide-gray-800 -my-2">
        <li
          v-for="approval in approvals"
          :key="approval.id"
          class="py-2 flex flex-wrap items-center gap-3"
        >
          <UIcon name="i-lucide-shield-alert" class="w-5 h-5 text-amber-500" />
          <div class="flex-1 min-w-0">
            <p class="text-sm">
              <span class="font-medium">{{ aiClientLabel(approval) }}</span>
              <template v-if="isBulkApproval(approval)">
                wants to keep making changes
              </template>
              <template v-else>
                wants to run
                <span class="font-mono text-xs">{{
                  toolName(approval.tool)
                }}</span>
              </template>
            </p>
            <p class="text-xs text-gray-500 dark:text-gray-400">
              Asked {{ formatAiDate(approval.createdAt) }}
            </p>
          </div>
          <UButton
            size="sm"
            color="warning"
            :to="`/ai/approvals/${approval.id}`"
          >
            Review
          </UButton>
        </li>
      </ul>

      <template #footer>
        <p class="text-xs text-gray-500 dark:text-gray-400">
          An approval is for exactly what the agent asked and runs once. It
          expires after 5 minutes.
        </p>
      </template>
    </UCard>
  </div>
</template>
