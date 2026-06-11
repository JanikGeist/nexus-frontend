<script setup lang="ts">
import type { ServiceEntry } from '~/composables/useAuth'

const { user, services, loading, error } = useAuth()

type HealthStatus = 'unknown' | 'ok' | 'error'
const healthStatuses = ref<Record<string, HealthStatus>>({})

async function checkHealth(service: ServiceEntry) {
  if (!service.health_url) return
  try {
    await $fetch(service.health_url)
    healthStatuses.value[service.slug] = 'ok'
  }
  catch {
    healthStatuses.value[service.slug] = 'error'
  }
}

watch(services, (list) => {
  list.forEach(checkHealth)
}, { immediate: true })
</script>

<template>
  <div>
    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl" />
    </div>

    <template v-else-if="user">
      <h1 class="text-2xl font-bold mb-1">
        Welcome, {{ user.first_name || user.username }}.
      </h1>
      <p class="text-gray-500 text-sm mb-8">
        Here are your available services.
      </p>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <NuxtLink to="/files" class="block">
          <UCard class="hover:ring-2 hover:ring-primary-500 transition-shadow cursor-pointer h-full">
            <template #header>
              <div class="flex items-center gap-2">
                <UIcon name="i-lucide-folder-open" class="text-yellow-400 w-5 h-5" />
                <h2 class="font-medium">
                  Files
                </h2>
              </div>
            </template>
            <p class="text-sm text-gray-500">
              Browse and manage your files.
            </p>
          </UCard>
        </NuxtLink>
      </div>

      <div v-if="services.length === 0" class="text-gray-500 text-sm">
        No services available.
      </div>
      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <template v-for="service in services" :key="service.slug">
          <a
            v-if="service.url"
            :href="service.url"
            target="_blank"
            rel="noopener noreferrer"
            class="block"
          >
            <UCard class="hover:ring-2 hover:ring-primary-500 transition-shadow cursor-pointer h-full">
              <template #header>
                <div class="flex items-center justify-between">
                  <h2 class="font-medium">{{ service.label }}</h2>
                  <span
                    v-if="service.health_url"
                    class="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    :class="{
                      'bg-green-500': healthStatuses[service.slug] === 'ok',
                      'bg-red-500': healthStatuses[service.slug] === 'error',
                      'bg-gray-400': !healthStatuses[service.slug] || healthStatuses[service.slug] === 'unknown',
                    }"
                    :title="healthStatuses[service.slug] === 'ok' ? 'Online' : healthStatuses[service.slug] === 'error' ? 'Offline' : 'Checking…'"
                  />
                </div>
              </template>
              <p class="text-sm text-gray-500">{{ service.slug }}</p>
            </UCard>
          </a>
          <NuxtLink
            v-else
            :to="`/services/${service.slug}`"
            class="block"
          >
            <UCard class="hover:ring-2 hover:ring-primary-500 transition-shadow cursor-pointer h-full">
              <template #header>
                <div class="flex items-center justify-between">
                  <h2 class="font-medium">{{ service.label }}</h2>
                  <span
                    v-if="service.health_url"
                    class="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    :class="{
                      'bg-green-500': healthStatuses[service.slug] === 'ok',
                      'bg-red-500': healthStatuses[service.slug] === 'error',
                      'bg-gray-400': !healthStatuses[service.slug] || healthStatuses[service.slug] === 'unknown',
                    }"
                    :title="healthStatuses[service.slug] === 'ok' ? 'Online' : healthStatuses[service.slug] === 'error' ? 'Offline' : 'Checking…'"
                  />
                </div>
              </template>
              <p class="text-sm text-gray-500">{{ service.slug }}</p>
            </UCard>
          </NuxtLink>
        </template>
      </div>
    </template>
  </div>
</template>
