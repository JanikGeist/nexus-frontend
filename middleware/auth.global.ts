const PUBLIC_PATHS = ["/login", "/share/"];

export default defineNuxtRouteMiddleware(async (to) => {
  if (!import.meta.client) return;
  if (PUBLIC_PATHS.some((p) => to.path.startsWith(p))) return;

  const { invalidateAuth, ensureAuth } = useAuth();

  // Force a fresh /api/user/me check on every navigation.
  // This ensures an expired JWT is detected and the user is redirected
  // to login instead of silently browsing stale state.
  invalidateAuth();
  await ensureAuth();
});
