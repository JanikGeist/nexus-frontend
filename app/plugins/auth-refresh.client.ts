// Auth state is read once per page load (middleware/auth.global.ts), so a tab
// left open would keep showing roles from the morning. When it becomes visible
// again after more than the proxy's refresh interval, the profile is re-read;
// the dashboard re-reads its cards when it mounts.
//
// Services enforce roles themselves (a 403), so a stale UI never grants
// anything; this keeps it from showing what the user can no longer use. An
// admin page the user just lost access to is left for the dashboard, the same
// place middleware/admin.ts sends someone who isn't an admin.
export default defineNuxtPlugin(() => {
  const { refreshMeIfStale } = useAuth();
  const router = useRouter();

  async function onBack() {
    if (document.visibilityState !== "visible") return;
    const { lostAdmin } = await refreshMeIfStale();
    if (lostAdmin && router.currentRoute.value.path.startsWith("/admin")) {
      await navigateTo("/");
    }
  }

  document.addEventListener("visibilitychange", onBack);
  window.addEventListener("focus", onBack);
});
