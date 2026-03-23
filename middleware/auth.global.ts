export default defineNuxtRouteMiddleware(async (to) => {
  // Skip auth check for login-related paths
  if (to.path.startsWith('/auth/') || to.path === '/login') {
    return
  }

  const { user, fetchMe } = useAuth()

  if (!user.value) {
    await fetchMe()
  }

  // If still no user after fetch, redirect to login
  if (!user.value) {
    return navigateTo('/auth/login', { external: true })
  }
})
