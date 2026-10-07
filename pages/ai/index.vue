<script setup lang="ts">
// /ai has no page of its own: it opens the tab that needs the user, or the
// setup for someone new. The parent renders this only once its state is loaded.
const state = useConnectedAiState();
void navigateTo(aiLandingTab(state), { replace: true });
</script>

<template>
  <div />
</template>
