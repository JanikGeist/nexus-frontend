<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})

// Grafana is served under /grafana on the same origin (see nexus-infra Traefik
// routing), so this is a same-origin iframe: the _oauth2_proxy SSO cookie flows
// with the request and Grafana silently logs the user in via the injected
// X-Auth-Request-Email header. `kiosk` hides Grafana's app chrome while keeping
// the dashboard's own time-range and service-filter controls.
const dashboardUrl = '/grafana/d/nexus-service-logs/service-logs?kiosk'
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">
        Service Logs
      </h1>
      <UButton
        to="/grafana"
        external
        target="_blank"
        icon="i-lucide-external-link"
        color="neutral"
        variant="ghost"
        size="sm"
      >
        Open in Grafana
      </UButton>
    </div>

    <div class="rounded-lg overflow-hidden ring-1 ring-gray-200 dark:ring-gray-800">
      <iframe
        :src="dashboardUrl"
        title="Service Logs"
        class="w-full h-[80vh] border-0"
      />
    </div>
  </div>
</template>
