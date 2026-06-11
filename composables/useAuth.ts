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

function buildAuthUrl(path: string, params: Record<string, string>): string {
  const qs = new URLSearchParams(params).toString()
  return `${path}?${qs}`
}

export function useAuth() {
  const isAuthenticated = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.roles.includes('ROLE_ADMIN') ?? false)

  async function tryRefresh(): Promise<boolean> {
    try {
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

    await fetchMe()

    if (!user.value) {
      const refreshed = await tryRefresh()
      if (refreshed) {
        await fetchMe()
      }
    }

    authChecked.value = true

    if (!user.value) {
      window.location.replace('/login')
    }
  }

  async function logout(): Promise<void> {
    const url = buildAuthUrl('/auth/logout', {
      frontend_id: 'frontend_test',
      redirect_uri: '/login',
    })
    window.location.replace(url)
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
