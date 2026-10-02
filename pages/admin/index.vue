<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})
</script>

<template>
  <div>
    <h1 class="text-2xl font-bold mb-6">
      Admin
    </h1>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <UCard>
        <template #header>
          <h3 class="font-medium">
            Users
          </h3>
        </template>
        <p class="text-sm text-gray-500 mb-4">
          Manage user accounts and roles
        </p>
        <UButton to="/admin/users" size="sm">
          Manage Users
        </UButton>
      </UCard>

      <UCard>
        <template #header>
          <h3 class="font-medium">
            Service Entries
          </h3>
        </template>
        <p class="text-sm text-gray-500 mb-4">
          Configure available services
        </p>
        <UButton to="/admin/service-entries" size="sm">
          Manage Services
        </UButton>
      </UCard>

      <UCard>
        <template #header>
          <h3 class="font-medium">
            Roles
          </h3>
        </template>
        <p class="text-sm text-gray-500 mb-4">
          View role definitions
        </p>
        <UButton to="/admin/roles" size="sm">
          View Roles
        </UButton>
      </UCard>

      <UCard>
        <template #header>
          <h3 class="font-medium">
            Files
          </h3>
        </template>
        <p class="text-sm text-gray-500 mb-4">
          Browse and manage user files
        </p>
        <UButton to="/admin/files" size="sm">
          Browse Files
        </UButton>
      </UCard>

      <UCard>
        <template #header>
          <h3 class="font-medium">
            Notifications
          </h3>
        </template>
        <p class="text-sm text-gray-500 mb-4">
          Send notifications to users or roles
        </p>
        <UButton to="/admin/notifications" size="sm">
          Send Notification
        </UButton>
      </UCard>

      <UCard>
        <template #header>
          <h3 class="font-medium">
            Ingredient Catalog
          </h3>
        </template>
        <p class="text-sm text-gray-500 mb-4">
          Curate the global ingredients used in recipes
        </p>
        <UButton to="/admin/ingredients" size="sm">
          Manage Catalog
        </UButton>
      </UCard>

      <UCard>
        <template #header>
          <h3 class="font-medium">
            API Documentation
          </h3>
        </template>
        <p class="text-sm text-gray-500 mb-4">
          Browse service endpoints and payload schemas
        </p>
        <UButton to="/admin/api-docs" size="sm">
          View API Docs
        </UButton>
      </UCard>

      <UCard>
        <template #header>
          <h3 class="font-medium">
            Service Logs
          </h3>
        </template>
        <p class="text-sm text-gray-500 mb-4">
          Browse aggregated container logs (Grafana + Loki)
        </p>
        <UButton to="/admin/logs" size="sm">
          View Logs
        </UButton>
      </UCard>
    </div>
  </div>
</template>
