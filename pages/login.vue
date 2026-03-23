<script setup lang="ts">
definePageMeta({
  layout: false,
})

onMounted(() => {
  navigateTo('/auth/login', { external: true })
})
</script>

<template>
  <div class="flex items-center justify-center min-h-screen">
    <p class="text-gray-500">
      Redirecting to login...
    </p>
  </div>
</template>
