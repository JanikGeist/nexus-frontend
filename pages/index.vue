<script setup lang="ts">
import { resolveComponent } from "vue";
import type { ServiceEntry } from "~/composables/useAuth";

const {
  user,
  services,
  servicesLoading,
  servicesFailed,
  loading,
  error,
  loadServices,
} = useAuth();

// Started in setup, so the first render already shows the spinner. Forced:
// the cards depend on the user's roles, which may have changed since they
// were last fetched.
loadServices(true);

const NuxtLinkComp = resolveComponent("NuxtLink");

type HealthStatus = "unknown" | "ok" | "error";
const healthStatuses = ref<Record<string, HealthStatus>>({});

async function checkHealth(service: ServiceEntry) {
  if (!service.healthUrl) return;
  try {
    await $fetch(service.healthUrl);
    healthStatuses.value[service.slug] = "ok";
  } catch {
    healthStatuses.value[service.slug] = "error";
  }
}

watch(
  services,
  (list) => {
    list.forEach(checkHealth);
  },
  { immediate: true },
);

function isExternal(url: string) {
  return url.startsWith("http://") || url.startsWith("https://");
}

function cardTag(service: ServiceEntry) {
  if (!service.url) return "div";
  return isExternal(service.url) ? "a" : NuxtLinkComp;
}

function cardAttrs(service: ServiceEntry) {
  if (!service.url) return {};
  if (isExternal(service.url)) {
    return { href: service.url, target: "_blank", rel: "noopener noreferrer" };
  }
  return { to: service.url };
}
</script>

<template>
  <div>
    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl" />
    </div>

    <template v-else-if="user">
      <h1 class="text-2xl font-bold mb-1">
        Welcome, {{ user.firstName || user.username }}.
      </h1>
      <p class="text-gray-500 text-sm mb-8">
        Here are your available services.
      </p>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <NuxtLink to="/files" class="block">
          <UCard
            class="hover:ring-2 hover:ring-primary-500 transition-shadow cursor-pointer h-full"
          >
            <template #header>
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-folder-open"
                  class="text-yellow-400 w-5 h-5"
                />
                <h2 class="font-medium">Files</h2>
              </div>
            </template>
            <p class="text-sm text-gray-500">Browse and manage your files.</p>
          </UCard>
        </NuxtLink>

        <NuxtLink to="/vacations" class="block">
          <UCard
            class="hover:ring-2 hover:ring-primary-500 transition-shadow cursor-pointer h-full"
          >
            <template #header>
              <div class="flex items-center gap-2">
                <UIcon
                  name="i-lucide-map-pinned"
                  class="text-sky-400 w-5 h-5"
                />
                <h2 class="font-medium">Vacations</h2>
              </div>
            </template>
            <p class="text-sm text-gray-500">
              Plan a trip together — propose places, vote, decide.
            </p>
          </UCard>
        </NuxtLink>
      </div>

      <div v-if="servicesLoading" class="flex justify-center py-4">
        <UIcon name="i-lucide-loader-circle" class="animate-spin text-xl" />
      </div>
      <div v-else-if="servicesFailed" class="flex items-center gap-3 text-sm">
        <span class="text-gray-500">Could not load your services.</span>
        <UButton
          size="xs"
          variant="soft"
          icon="i-lucide-refresh-cw"
          @click="loadServices(true)"
          >Retry</UButton
        >
      </div>
      <div v-else-if="services.length === 0" class="text-gray-500 text-sm">
        No services available.
      </div>
      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <component
          :is="cardTag(service)"
          v-for="service in services"
          :key="service.slug"
          v-bind="cardAttrs(service)"
          class="block"
        >
          <UCard
            :class="[
              'h-full transition-shadow',
              service.url
                ? 'hover:ring-2 hover:ring-primary-500 cursor-pointer'
                : 'cursor-default',
            ]"
          >
            <template #header>
              <div class="flex items-center justify-between">
                <h2 class="font-medium">{{ service.label }}</h2>
                <span
                  v-if="service.healthUrl"
                  class="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  :class="{
                    'bg-green-500': healthStatuses[service.slug] === 'ok',
                    'bg-red-500': healthStatuses[service.slug] === 'error',
                    'bg-gray-400':
                      !healthStatuses[service.slug] ||
                      healthStatuses[service.slug] === 'unknown',
                  }"
                  :title="
                    healthStatuses[service.slug] === 'ok'
                      ? 'Online'
                      : healthStatuses[service.slug] === 'error'
                        ? 'Offline'
                        : 'Checking…'
                  "
                />
              </div>
            </template>
            <p class="text-sm text-gray-500">{{ service.slug }}</p>
          </UCard>
        </component>
      </div>
    </template>
  </div>
</template>
