<script setup lang="ts">
const { user, services, loading, error } = useAuth()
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

      <div v-if="services.length === 0" class="text-gray-500 text-sm">
        No services available.
      </div>
      <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <UCard v-for="service in services" :key="service.slug">
          <template #header>
            <h2 class="font-medium">{{ service.label }}</h2>
          </template>
          <p class="text-sm text-gray-500">{{ service.slug }}</p>
        </UCard>
      </div>
    </template>
  </div>
</template>
