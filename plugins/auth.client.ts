export default defineNuxtPlugin(async () => {
  const route = useRoute()

  if (route.path.startsWith('/auth/') || route.path === '/login') {
    return
  }

  const { ensureAuth } = useAuth()
  await ensureAuth(route.fullPath)
})
