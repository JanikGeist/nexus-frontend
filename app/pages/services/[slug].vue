<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
const route = useRoute();
const { user, services, servicesLoaded, servicesFailed, loadServices } =
  useAuth();

loadServices();

const slug = computed(() => route.params.slug as string);
const service = computed(
  () => services.value.find((s) => s.slug === slug.value) ?? null,
);

const pingResult = ref<Record<string, unknown> | null>(null);
const pingLoading = ref(false);
const pingError = ref<string | null>(null);

async function sendPing() {
  pingLoading.value = true;
  pingError.value = null;
  pingResult.value = null;
  try {
    pingResult.value = await $fetch<Record<string, unknown>>(`/api/svc-a/ping`);
  } catch (err: unknown) {
    pingError.value = apiErrorMessage(err, "Request failed");
  } finally {
    pingLoading.value = false;
  }
}
</script>

<template>
  <div>
    <!-- Access Denied only once the cards request has completed without this
         service in it; until then (or if it failed) there is nothing to judge. -->
    <div
      v-if="!user || (!service && !servicesLoaded && !servicesFailed)"
      class="flex justify-center py-12"
    >
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl" />
    </div>

    <template v-else-if="!service && !servicesLoaded">
      <UCard class="max-w-md mx-auto mt-12">
        <template #header>
          <div class="flex items-center gap-2 text-red-500">
            <UIcon name="i-lucide-triangle-alert" class="text-xl" />
            <h1 class="font-semibold">Could not load your services</h1>
          </div>
        </template>
        <p class="text-sm text-gray-500">
          The list of services you have access to did not load. Try again.
        </p>
        <template #footer>
          <UButton icon="i-lucide-refresh-cw" @click="loadServices(true)"
            >Retry</UButton
          >
        </template>
      </UCard>
    </template>

    <template v-else-if="!service">
      <UCard class="max-w-md mx-auto mt-12">
        <template #header>
          <div class="flex items-center gap-2 text-red-500">
            <UIcon name="i-lucide-shield-x" class="text-xl" />
            <h1 class="font-semibold">Access Denied</h1>
          </div>
        </template>
        <p class="text-sm text-gray-500">
          You do not have access to <code class="font-mono">{{ slug }}</code
          >. Ask an admin to assign you the required role.
        </p>
        <template #footer>
          <NuxtLink to="/">
            <UButton variant="ghost" icon="i-lucide-arrow-left"
              >Back to dashboard</UButton
            >
          </NuxtLink>
        </template>
      </UCard>
    </template>

    <template v-else>
      <div class="flex items-center gap-2 mb-1">
        <NuxtLink to="/">
          <UButton variant="ghost" icon="i-lucide-arrow-left" size="sm" />
        </NuxtLink>
        <h1 class="text-2xl font-bold">{{ service.label }}</h1>
      </div>
      <p class="text-gray-500 text-sm mb-8 ml-9">{{ service.slug }}</p>

      <UCard class="max-w-2xl">
        <template #header>
          <h2 class="font-medium">Ping test</h2>
        </template>

        <div class="space-y-4">
          <p class="text-sm text-gray-500">
            Sends a request to <code class="font-mono">nexus-svc-a</code>, which
            calls <code class="font-mono">nexus-svc-b</code> via a delegation
            JWT and returns the combined response.
          </p>

          <UButton
            icon="i-lucide-send"
            :loading="pingLoading"
            @click="sendPing"
          >
            Send ping
          </UButton>

          <UAlert v-if="pingError" color="error" :title="pingError" />

          <pre
            v-if="pingResult"
            class="bg-gray-50 dark:bg-gray-900 rounded p-4 text-xs overflow-auto"
            >{{ JSON.stringify(pingResult, null, 2) }}</pre>
        </div>
      </UCard>
    </template>
  </div>
</template>
