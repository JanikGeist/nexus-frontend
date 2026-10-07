export default defineNuxtRouteMiddleware((to) => {
  // Login and public share routes are always public
  if (to.path === "/login" || to.path.startsWith("/share/")) return;

  // SSR only: the session cookie is httpOnly so it's only readable server-side.
  // Redirect to /login before rendering the page to avoid any flash.
  if (import.meta.server) {
    const session = useCookie("_oauth2_proxy");
    if (!session.value) {
      return navigateTo({
        path: "/login",
        query: { rd: useRequestURL().href },
      });
    }
  }
});
