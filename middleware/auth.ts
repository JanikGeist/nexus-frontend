export default defineNuxtRouteMiddleware((to) => {
  // Auth service routes are always public
  if (to.path.startsWith('/auth/')) return

  const jwt = useCookie('nexus_jwt')

  if (to.path === '/login') {
    // Bounce authenticated users away from the login page (SSR only — cookie is httpOnly)
    if (import.meta.server && jwt.value) {
      return navigateTo('/')
    }
    return
  }

  // All other routes: redirect unauthenticated users to login (SSR only)
  if (import.meta.server && !jwt.value) {
    return navigateTo('/login')
  }
})
