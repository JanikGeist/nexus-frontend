<template>
  <UApp>
    <!-- One layout for every page, so a navigation never tears down the chrome
         (and the live streams its banner holds). A page that wants the full
         screen width (a map, a dashboard) sets `definePageMeta({ wide: true })`:
         the cap that keeps prose readable just wastes space there. The padding
         stays UContainer's, so the header lines up either way. -->
    <UContainer :class="{ 'max-w-none': route.meta.wide }">
      <AppHeader />
      <ClientOnly>
        <AiApprovalBanner />
      </ClientOnly>
      <main>
        <slot />
      </main>
    </UContainer>
  </UApp>
</template>

<script setup lang="ts">
const route = useRoute();
</script>
