<script setup lang="ts">
import { toolName } from "~/utils/aiApproval";
import { apiErrorMessage } from "~/utils/apiError";
import type { ActivityOutcome, AiActivity } from "~/composables/useConnectedAi";

const toast = useToast();
const api = useConnectedAi();
const { connections } = useConnectedAiState();

const PAGE_SIZE = 25;
const activity = ref<AiActivity[]>([]);
const cursor = ref<string | null>(null);
const agent = ref<string>("all");
const loading = ref(true);
const loadingMore = ref(false);

const agentOptions = computed(() => [
  { label: "All agents", value: "all" },
  ...connections.value.map((c) => ({
    label: `${aiClientLabel(c)} (${c.clientHost})`,
    value: c.clientId,
  })),
]);

const filter = () => (agent.value !== "all" ? { clientId: agent.value } : {});

async function load() {
  try {
    const page = await api.fetchActivity({ limit: PAGE_SIZE, ...filter() });
    activity.value = page.items;
    cursor.value = page.nextCursor;
  } finally {
    loading.value = false;
  }
}

async function loadMore() {
  if (!cursor.value) return;
  loadingMore.value = true;
  try {
    const page = await api.fetchActivity({
      limit: PAGE_SIZE,
      cursor: cursor.value,
      ...filter(),
    });
    activity.value = [...activity.value, ...page.items];
    cursor.value = page.nextCursor;
  } catch (err) {
    toast.add({
      title: "Could not load more activity",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    loadingMore.value = false;
  }
}

function loadOrToast() {
  load().catch((err) =>
    toast.add({
      title: "Could not load the activity",
      description: apiErrorMessage(err),
      color: "error",
    }),
  );
}

watch(agent, () => {
  loading.value = true;
  loadOrToast();
});

// Only the first page refreshes itself; once more is loaded, the list stays put.
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  loadOrToast();
  timer = setInterval(() => {
    if (activity.value.length <= PAGE_SIZE) load().catch(() => {});
  }, 15_000);
});
onUnmounted(() => clearInterval(timer));

const timeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "short",
  timeStyle: "medium",
});

const OUTCOME: Record<
  ActivityOutcome,
  { label: string; color: "success" | "warning" | "error" | "neutral" | "info" }
> = {
  OK: { label: "Done", color: "success" },
  TERMS: { label: "Terms not accepted", color: "warning" },
  PENDING: { label: "Not confirmed", color: "warning" },
  BLOCKED: { label: "Disconnected", color: "neutral" },
  SWITCHED_OFF: { label: "Permission off", color: "neutral" },
  PERMISSION_MISSING: { label: "Asked for permission", color: "info" },
  APPROVAL_NEEDED: { label: "Waiting for your OK", color: "warning" },
  DENIED: { label: "Not approved", color: "neutral" },
  INVALID_INPUT: { label: "Invalid request", color: "warning" },
  API_ERROR: { label: "Service error", color: "error" },
  ERROR: { label: "Failed", color: "error" },
};
</script>

<template>
  <div class="max-w-3xl">
    <UCard>
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-base font-semibold">Activity</h2>
          <USelect
            v-model="agent"
            :items="agentOptions"
            size="sm"
            class="w-56"
            aria-label="Show the activity of"
          />
        </div>
      </template>

      <p
        v-if="activity.length === 0"
        class="text-sm text-gray-500 dark:text-gray-400"
      >
        {{
          loading
            ? "Loading…"
            : "Nothing yet. Every request an AI agent makes shows up here, including refused ones."
        }}
      </p>

      <ul v-else class="divide-y divide-gray-200 dark:divide-gray-800 -my-2">
        <!-- Phones: time and outcome on the first line, tool and agent below. -->
        <li
          v-for="item in activity"
          :key="item.id"
          class="py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
        >
          <span
            class="text-xs text-gray-500 dark:text-gray-400 w-36 shrink-0 tabular-nums"
            >{{ timeFormat.format(new Date(item.at)) }}</span
          >
          <UBadge
            :color="OUTCOME[item.outcome].color"
            variant="subtle"
            size="sm"
            class="ml-auto sm:ml-0 sm:order-last"
          >
            {{ OUTCOME[item.outcome].label
            }}{{
              item.outcome === "API_ERROR" && item.status
                ? ` ${item.status}`
                : ""
            }}
          </UBadge>
          <div
            class="flex items-center gap-3 min-w-0 basis-full sm:basis-0 sm:flex-1"
          >
            <span class="font-mono text-xs truncate">{{
              toolName(item.tool)
            }}</span>
            <span
              class="text-xs text-gray-500 dark:text-gray-400 truncate ml-auto"
              >{{ aiClientLabel(item) }}</span
            >
          </div>
        </li>
      </ul>

      <template #footer>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-xs text-gray-500 dark:text-gray-400">
            Only which tool ran and how it ended, never what was sent or
            returned. Kept for 90 days.
          </p>
          <UButton
            v-if="cursor"
            size="sm"
            variant="outline"
            :loading="loadingMore"
            @click="loadMore"
          >
            Load more
          </UButton>
        </div>
      </template>
    </UCard>
  </div>
</template>
