<script setup lang="ts">
import type { AiApproval } from "~/composables/useConnectedAi";

// Every page shows it while an AI agent waits for the user's OK. Live through
// nexus-realtime (mcp-approvals:<sub>), plus a fetch on mount so a banner is
// there even if an event was missed.
const { user } = useAuth();
const api = useConnectedAi();
const route = useRoute();
const { subscribe } = useRealtime();

const pending = ref<AiApproval[]>([]);
let unsubscribe: (() => void) | undefined;

async function refresh() {
  try {
    pending.value = (await api.fetchApprovals()).items;
  } catch {
    // Not connected to AI, or the session is gone: no banner.
    pending.value = [];
  }
}

watch(
  () => user.value?.idpId,
  (id) => {
    unsubscribe?.();
    unsubscribe = undefined;
    if (!id) return;
    void refresh();
    unsubscribe = subscribe(approvalsTopic(id), () => void refresh());
  },
  { immediate: true },
);
onUnmounted(() => unsubscribe?.());

// The Connected AI pages already list what the banner would.
const visible = computed(
  () =>
    pending.value.length > 0 &&
    route.path !== "/ai" &&
    !route.path.startsWith("/ai/"),
);
const target = computed(() =>
  pending.value.length === 1
    ? `/ai/approvals/${pending.value[0]!.id}`
    : "/ai/approvals",
);
</script>

<template>
  <UAlert
    v-if="visible"
    color="warning"
    variant="subtle"
    icon="i-lucide-shield-alert"
    class="mb-6"
    :title="
      pending.length === 1
        ? 'An AI agent asks for your OK'
        : `${pending.length} AI actions wait for your OK`
    "
    description="Nothing happens until you approve it."
    :actions="[
      {
        label: 'Review',
        to: target,
        color: 'warning',
        variant: 'solid',
        size: 'sm',
      },
    ]"
  />
</template>
