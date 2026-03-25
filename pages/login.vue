<script setup lang="ts">
definePageMeta({
  layout: false,
})

const loginUrl = '/auth/login?frontend_id=frontend_test&redirect_uri=%2F'
</script>

<template>
  <div class="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-gray-950">
    <UCard class="w-full max-w-sm">
      <template #header>
        <h1 class="text-xl font-bold text-center">
          Nexus
        </h1>
      </template>

      <p class="text-gray-500 text-sm text-center mb-4">
        Sign in to access your dashboard.
      </p>

      <UButton :to="loginUrl" external block size="lg">
        Sign in
      </UButton>
    </UCard>
  </div>
</template>
