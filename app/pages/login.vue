<script setup lang="ts">
definePageMeta({
  layout: false,
});

const { authBaseUrl } = useRuntimeConfig().public;
const url = useRequestURL();
const origin = url.origin;

// Honour a same-site ?rd= return target (e.g. arriving from ha.<domain> when
// logged out) so the user lands back where they came from after signing in.
// Restricted to the current registrable domain to prevent open redirects;
// oauth2-proxy enforces its own whitelist too, so this is defence-in-depth.
function safeReturnTo(rd: unknown): string {
  if (typeof rd !== "string" || !rd) return `${origin}/`;
  try {
    const target = new URL(rd);
    if (target.protocol !== "https:" && target.protocol !== "http:")
      return `${origin}/`;
    const base = url.hostname.split(".").slice(-2).join(".");
    if (
      target.hostname === url.hostname ||
      target.hostname.endsWith(`.${base}`)
    ) {
      return target.toString();
    }
  } catch {
    // rd is not a valid absolute URL — fall through to the default
  }
  return `${origin}/`;
}

const returnTo = safeReturnTo(useRoute().query.rd);
const loginUrl = `${authBaseUrl}/oauth2/sign_in?rd=${encodeURIComponent(returnTo)}`;
</script>

<template>
  <div
    class="flex items-center justify-center min-h-screen bg-gray-50 dark:bg-gray-950"
  >
    <UCard class="w-full max-w-sm">
      <template #header>
        <h1 class="text-xl font-bold text-center">Nexus</h1>
      </template>

      <p class="text-gray-500 text-sm text-center mb-4">
        Sign in to access your dashboard.
      </p>

      <UButton :to="loginUrl" external block size="lg"> Sign in </UButton>
    </UCard>
  </div>
</template>
