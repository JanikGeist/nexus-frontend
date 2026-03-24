export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path.startsWith('/auth/') || to.path === '/login') {
    return
  }

  const { user, fetchMe } = useAuth()

  if (!user.value) {
    await fetchMe()
  }

  // fetchMe handles the redirect to login internally (including silent refresh)
  // so if user is still null here, it means we're already navigating to login
})
