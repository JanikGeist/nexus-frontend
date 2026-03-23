<script setup lang="ts">
const { user, services, loading, error, fetchMe } = useAuth()

onMounted(() => {
  if (!user.value) {
    fetchMe()
  }
})
</script>

<template>
  <div>
    <h1 class="text-2xl font-bold mb-6">
      Dashboard
    </h1>

    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl" />
    </div>

    <template v-else-if="user">
      <div class="mb-8">
        <p class="text-gray-600 dark:text-gray-400">
          Welcome, <strong>{{ user.username || user.email }}</strong>
        </p>
      </div>

      <h2 class="text-lg font-semibold mb-4">
        Available Services
      </h2>

      <div v-if="services.length === 0" class="text-gray-500">
        No services available.
      </div>

      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <UCard v-for="service in services" :key="service.slug">
          <template #header>
            <h3 class="font-medium">
              {{ service.label }}
            </h3>
          </template>
          <p class="text-sm text-gray-500">
            {{ service.slug }}
          </p>
        </UCard>
      </div>
    </template>
  </div>
</template>
