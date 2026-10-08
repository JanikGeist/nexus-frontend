<script setup lang="ts">
// The room itself lives in ChatRoomPanel, so the trip page can host the same
// conversation in a drawer. What stays here is everything that is only true of
// this being a page: the route, the width, the viewport fit, and where you go
// when the conversation ends.

definePageMeta({ middleware: "auth" });

const route = useRoute();
const roomId = computed(() => route.params.id as string);

const shell = ref<HTMLElement | null>(null);

/**
 * Fills from the shell's own top to the bottom of the viewport.
 *
 * Measured rather than a hard-coded offset because the app header wraps to a
 * different height on small screens, and dvh rather than vh because a mobile
 * address bar collapsing must not leave the composer off-screen.
 */
const shellStyle = ref({ height: "100dvh" });
function fitViewport() {
  const el = shell.value;
  if (!el) return;
  shellStyle.value = {
    height: `calc(100dvh - ${Math.round(el.getBoundingClientRect().top)}px)`,
  };
}

onMounted(() => {
  fitViewport();
  window.addEventListener("resize", fitViewport);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", fitViewport);
});
</script>

<template>
  <div ref="shell" :style="shellStyle" class="mx-auto w-full max-w-3xl">
    <ChatRoomPanel
      :room-id="roomId"
      show-back
      @revoked="navigateTo('/chat')"
      @left="navigateTo('/chat')"
    />
  </div>
</template>
