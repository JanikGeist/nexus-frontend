export default defineNuxtRouteMiddleware((to) => {
  // Auth service, login, and public share routes are always public
  if (to.path === '/login' || to.path.startsWith('/auth/') || to.path.startsWith('/share/')) return

  // SSR only: cookie is httpOnly so it's only readable server-side.
  // Redirect to /login before rendering the page to avoid any flash.
  if (import.meta.server) {
    const jwt = useCookie('nexus_jwt')
    if (!jwt.value) {
      return navigateTo('/login')
    }
  }
})
