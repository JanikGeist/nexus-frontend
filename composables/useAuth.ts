export interface UserProfile {
  id: string
  idp_id: string
  email: string
  username: string
  first_name: string | null
  last_name: string | null
  age: number | null
  avatar_url: string | null
  roles: string[]
}

export interface ServiceEntry {
  slug: string
  label: string
  health_url: string | null
  url: string | null
}

interface MeResponse {
  user: UserProfile | null
  services: ServiceEntry[]
}

const user = ref<UserProfile | null>(null)
const services = ref<ServiceEntry[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const authChecked = ref(false)

export function useAuth() {
  const isAuthenticated = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.roles.includes('ROLE_ADMIN') ?? false)

  async function fetchMe(): Promise<void> {
    loading.value = true
    error.value = null

    try {
      const data = await $fetch<MeResponse>('/api/user/me')
      user.value = data.user
      services.value = data.services
    }
    catch (err: unknown) {
      const e = err as { status?: number; statusCode?: number; response?: { status?: number }; message?: string }
      const status = e?.status || e?.statusCode || e?.response?.status
      if ([401, 403].includes(status ?? 0)) {
        user.value = null
        services.value = []
        authChecked.value = false
        return
      }
      error.value = e?.message ?? 'Failed to load profile'
    }
    finally {
      loading.value = false
    }
  }

  async function ensureAuth(): Promise<void> {
    if (authChecked.value && user.value) return

    // Session refresh is handled transparently by oauth2-proxy — a 401 here
    // simply means the session is gone and the user must sign in again.
    await fetchMe()

    authChecked.value = true

    if (!user.value) {
      window.location.replace('/login')
    }
  }

  async function logout(): Promise<void> {
    const { authBaseUrl, oidcLogoutUrl } = useRuntimeConfig().public
    // Chain both logouts: /oauth2/sign_out clears the proxy session cookie,
    // then rd sends the browser to Keycloak's end-session endpoint so the SSO
    // session dies too — otherwise the next login completes silently.
    const postLogout = encodeURIComponent(`${window.location.origin}/login`)
    const keycloakLogout = `${oidcLogoutUrl}?client_id=oauth2-proxy&post_logout_redirect_uri=${postLogout}`
    window.location.replace(`${authBaseUrl}/oauth2/sign_out?rd=${encodeURIComponent(keycloakLogout)}`)
  }

  function invalidateAuth(): void {
    authChecked.value = false
  }

  return {
    user: readonly(user),
    services: readonly(services),
    isAuthenticated,
    isAdmin,
    loading: readonly(loading),
    error: readonly(error),
    authChecked: readonly(authChecked),
    fetchMe,
    ensureAuth,
    invalidateAuth,
    logout,
  }
}
