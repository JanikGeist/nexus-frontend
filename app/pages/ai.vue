<script setup lang="ts">
// Parent of the Connected AI area: banner, tab bar, and the active tab's page.
// It loads the shared state once (useConnectedAiState) and keeps it current.
const route = useRoute();
const state = provideConnectedAiState();
const { connections, approvals, notice, loaded, loadError } = state;

const pendingAgents = computed(
  () => connections.value.filter((c) => c.status === "PENDING").length,
);
const activeAgents = computed(
  () => connections.value.filter((c) => c.status === "ACTIVE").length,
);
const waiting = computed(() => approvals.value.length + pendingAgents.value);

const tabs = computed(() => [
  {
    label: "Agents",
    to: "/ai/agents",
    icon: "i-lucide-bot",
    count: pendingAgents.value,
  },
  {
    label: "Approvals",
    to: "/ai/approvals",
    icon: "i-lucide-shield-check",
    count: approvals.value.length,
  },
  {
    label: "Activity",
    to: "/ai/activity",
    icon: "i-lucide-activity",
    count: 0,
  },
  { label: "Setup", to: "/ai/setup", icon: "i-lucide-plug", count: 0 },
]);

const isActive = (to: string) =>
  route.path === to || route.path.startsWith(`${to}/`);
</script>

<template>
  <div>
    <div
      class="app-hero relative overflow-hidden rounded-2xl px-6 py-6 sm:px-8 sm:py-7 mb-6 text-white"
    >
      <div
        class="relative z-10 flex items-center justify-between gap-4 flex-wrap"
      >
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-bot" class="w-7 h-7 shrink-0" />
            <h1 class="text-2xl sm:text-3xl font-bold">Connected AI</h1>
          </div>
          <p class="text-sm/relaxed opacity-90 mt-1 max-w-md">
            Let an AI agent like Claude read and change your Nexus data for you,
            and decide which agents may do that.
          </p>
        </div>
        <div v-if="loaded && !loadError" class="flex items-center gap-5">
          <NuxtLink
            v-if="notice && !notice.accepted"
            to="/ai/setup"
            class="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm font-medium hover:bg-white/30"
          >
            <UIcon name="i-lucide-circle-alert" class="w-4 h-4" />
            Setup not finished
          </NuxtLink>
          <NuxtLink
            v-else-if="waiting > 0"
            :to="approvals.length > 0 ? '/ai/approvals' : '/ai/agents'"
            class="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm font-medium hover:bg-white/30"
          >
            <UIcon name="i-lucide-shield-alert" class="w-4 h-4" />
            {{ waiting }} {{ waiting === 1 ? "waits" : "wait" }} for you
          </NuxtLink>
          <div class="text-right">
            <p class="text-4xl sm:text-5xl font-bold tabular-nums leading-none">
              {{ activeAgents }}
            </p>
            <p class="text-xs opacity-90 mt-1">
              {{ activeAgents === 1 ? "agent" : "agents" }} connected
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- Scrolls sideways on narrow screens, never vertically: overflow-x-auto
         would otherwise make overflow-y auto too. -->
    <nav
      class="flex gap-1 border-b border-gray-200 dark:border-gray-800 mb-6 overflow-x-auto overflow-y-hidden"
    >
      <NuxtLink
        v-for="tab in tabs"
        :key="tab.to"
        :to="tab.to"
        class="flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 whitespace-nowrap transition-colors"
        :class="
          isActive(tab.to)
            ? 'border-primary-500 text-primary-600 dark:text-primary-400'
            : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
        "
      >
        <UIcon :name="tab.icon" class="w-4 h-4" />
        {{ tab.label }}
        <UBadge
          v-if="tab.count > 0"
          color="warning"
          variant="solid"
          size="sm"
          class="rounded-full tabular-nums"
        >
          {{ tab.count }}
        </UBadge>
      </NuxtLink>
    </nav>

    <UAlert
      v-if="loadError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="This page could not be loaded"
      :description="loadError"
    />
    <div v-else-if="!loaded" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>
    <NuxtPage v-else />
  </div>
</template>
