export interface UserProfile {
  id: string
  idp_id: string
  email: string
  username: string
  roles: string[]
}

export interface ServiceEntry {
  slug: string
  label: string
}

interface MeResponse {
  user: UserProfile | null
  services: ServiceEntry[]
}

const user = ref<UserProfile | null>(null)
const services = ref<ServiceEntry[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const refreshAttempted = ref(false)

export function useAuth() {
  const isAuthenticated = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.roles.includes('ROLE_ADMIN') ?? false)

  async function tryRefresh(): Promise<boolean> {
    try {
      // /auth/refresh reads the nexus_refresh cookie, exchanges it with
      // Keycloak, and sets a fresh nexus_jwt cookie. On success it returns
      // a redirect (3xx) which $fetch follows automatically, but we only
      // care whether the call succeeded.
      await $fetch('/auth/refresh', { redirect: 'manual' })
      return true
    }
    catch {
      return false
    }
  }

  async function fetchMe(): Promise<void> {
    loading.value = true
    error.value = null

    try {
      const data = await $fetch<MeResponse>('/api/user/me')
      user.value = data.user
      services.value = data.services
      refreshAttempted.value = false
    }
    catch (err: any) {
      if (err?.status === 401 || err?.statusCode === 401) {
        // Try silent refresh once before giving up
        if (!refreshAttempted.value) {
          refreshAttempted.value = true
          const refreshed = await tryRefresh()
          if (refreshed) {
            // Retry the original request with the new cookie
            try {
              const data = await $fetch<MeResponse>('/api/user/me')
              user.value = data.user
              services.value = data.services
              refreshAttempted.value = false
              return
            }
            catch {
              // Refresh succeeded but /me still failed — fall through to login
            }
          }
        }

        user.value = null
        services.value = []
        await redirectToLogin()
        return
      }
      error.value = err?.message ?? 'Failed to load profile'
    }
    finally {
      loading.value = false
    }
  }

  function redirectToLogin(): Promise<void> {
    const returnPath = window.location.pathname + window.location.search
    const params = new URLSearchParams({
      frontend_id: 'frontend_test',
      redirect_uri: returnPath || '/',
    })
    return navigateTo(`/auth/login?${params}`, { external: true })
  }

  async function logout(): Promise<void> {
    user.value = null
    services.value = []
    const params = new URLSearchParams({
      frontend_id: 'frontend_test',
      redirect_uri: '/',
    })
    await navigateTo(`/auth/logout?${params}`, { external: true })
  }

  return {
    user: readonly(user),
    services: readonly(services),
    isAuthenticated,
    isAdmin,
    loading: readonly(loading),
    error: readonly(error),
    fetchMe,
    logout,
  }
}
