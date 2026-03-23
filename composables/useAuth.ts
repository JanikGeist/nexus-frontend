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
    catch (err: any) {
      if (err?.status === 401 || err?.statusCode === 401) {
        user.value = null
        services.value = []
        await navigateTo('/auth/login', { external: true })
        return
      }
      error.value = err?.message ?? 'Failed to load profile'
    }
    finally {
      loading.value = false
    }
  }

  async function logout(): Promise<void> {
    await navigateTo('/auth/logout', { external: true })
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
