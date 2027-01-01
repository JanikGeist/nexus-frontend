const PUBLIC_PATHS = ["/login", "/share/"];

export default defineNuxtRouteMiddleware(async (to) => {
  if (!import.meta.client) return;
  if (PUBLIC_PATHS.some((p) => to.path.startsWith(p))) return;

  // The session is checked once, on the first page of a visit (the profile
  // every page needs). Later navigations make no /me call: a session that
  // expires meanwhile shows as a 401 on the next request, which
  // plugins/auth-redirect.client.ts sends to /login.
  await useAuth().ensureAuth();
});
