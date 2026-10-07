export interface UserProfile {
  id: string;
  idpId: string;
  email: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  age: number | null;
  avatarUrl: string | null;
  roles: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ServiceEntry {
  slug: string;
  label: string;
  healthUrl: string | null;
  url: string | null;
}

const user = ref<UserProfile | null>(null);
const services = ref<ServiceEntry[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const authChecked = ref(false);

export function useAuth() {
  const isAuthenticated = computed(() => user.value !== null);
  const isAdmin = computed(
    () => user.value?.roles.includes("ROLE_ADMIN") ?? false,
  );

  async function fetchMe(): Promise<void> {
    loading.value = true;
    error.value = null;

    try {
      // The profile and the dashboard cards are separate resources; both are
      // needed for the first render, so they load side by side.
      const [me, cards] = await Promise.all([
        $fetch<UserProfile>("/api/user/me"),
        $fetch<{ items: ServiceEntry[] }>("/api/user/me/services"),
      ]);
      user.value = me;
      services.value = cards.items;
    } catch (err: unknown) {
      const e = err as {
        status?: number;
        statusCode?: number;
        response?: { status?: number };
        message?: string;
      };
      const status = e?.status || e?.statusCode || e?.response?.status;
      if ([401, 403].includes(status ?? 0)) {
        user.value = null;
        services.value = [];
        authChecked.value = false;
        return;
      }
      error.value = e?.message ?? "Failed to load profile";
    } finally {
      loading.value = false;
    }
  }

  async function ensureAuth(): Promise<void> {
    if (authChecked.value && user.value) return;

    // Session refresh is handled transparently by oauth2-proxy — a 401 here
    // simply means the session is gone and the user must sign in again.
    await fetchMe();

    authChecked.value = true;

    if (!user.value) {
      // Come back to the page that was asked for (a deep link like /ai, or the
      // link in a notification) instead of the dashboard.
      window.location.replace(
        `/login?rd=${encodeURIComponent(window.location.href)}`,
      );
    }
  }

  async function logout(): Promise<void> {
    const { authBaseUrl } = useRuntimeConfig().public;
    // /oauth2/sign_out clears the proxy session cookie and ends the Keycloak SSO
    // session server-side (oauth2-proxy backend logout with the id_token as hint),
    // so the next login asks for credentials again and no confirmation page appears.
    const postLogout = encodeURIComponent(`${window.location.origin}/login`);
    window.location.replace(`${authBaseUrl}/oauth2/sign_out?rd=${postLogout}`);
  }

  function invalidateAuth(): void {
    authChecked.value = false;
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
  };
}
