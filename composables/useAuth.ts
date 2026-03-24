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
    catch (err: any) {
      const status = err?.status || err?.statusCode || err?.response?.status
      if ([401, 403].includes(status)) {
        user.value = null
        services.value = []
        return
      }
      error.value = err?.message ?? 'Failed to load profile'
    }
    finally {
      loading.value = false
    }
  }

  async function ensureAuth(returnPath?: string): Promise<void> {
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
      const url = buildAuthUrl('/auth/login', {
        frontend_id: 'frontend_test',
        redirect_uri: returnPath || '/',
      })
      await navigateTo(url, { external: true })
    }
  }

  async function logout(): Promise<void> {
    user.value = null
    services.value = []
    authChecked.value = false
    const url = buildAuthUrl('/auth/logout', {
      frontend_id: 'frontend_test',
      redirect_uri: '/',
    })
    await navigateTo(url, { external: true })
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
    logout,
  }
}
