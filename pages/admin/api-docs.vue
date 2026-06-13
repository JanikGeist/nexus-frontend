<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})
</script>

<template>
  <div>
    <h1 class="text-2xl font-bold mb-6">
      API Documentation
    </h1>

    <ClientOnly>
      <ApiReferenceViewer />
      <template #fallback>
        <p class="text-sm text-gray-500">
          Loading API reference…
        </p>
      </template>
    </ClientOnly>
  </div>
</template>
