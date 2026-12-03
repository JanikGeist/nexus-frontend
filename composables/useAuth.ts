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
const servicesLoaded = ref(false);
const servicesLoading = ref(false);
/** The last cards request failed (anything but a 401, which signs out). */
const servicesFailed = ref(false);
let redirecting = false;
/** When /me was last requested (ms); see `refreshMeIfStale`. */
let meRequestedAt = 0;
/** oauth2-proxy re-issues the token (and so the roles) this often (COOKIE_REFRESH). */
const ME_MAX_AGE_MS = 4 * 60_000;

export function useAuth() {
  const isAuthenticated = computed(() => user.value !== null);
  const isAdmin = computed(
    () => user.value?.roles.includes("ROLE_ADMIN") ?? false,
  );

  async function fetchMe(): Promise<void> {
    meRequestedAt = Date.now();
    loading.value = true;
    error.value = null;

    try {
      user.value = await $fetch<UserProfile>("/api/user/me");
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
        servicesLoaded.value = false;
        authChecked.value = false;
        return;
      }
      error.value = e?.message ?? "Failed to load profile";
    } finally {
      loading.value = false;
    }
  }

  /**
   * The dashboard cards. Only the dashboard (and a service page) show them, so
   * they are fetched there and kept, instead of on every navigation.
   */
  async function loadServices(force = false): Promise<void> {
    if (servicesLoaded.value && !force) return;
    servicesLoading.value = true;
    servicesFailed.value = false;
    try {
      const cards = await $fetch<{ items: ServiceEntry[] }>(
        "/api/user/me/services",
      );
      services.value = cards.items;
      servicesLoaded.value = true;
    } catch {
      // A 401 is handled globally; any other failure leaves the list as it
      // was and is reported through `servicesFailed`, so a page can offer a retry.
      servicesFailed.value = true;
    } finally {
      servicesLoading.value = false;
    }
  }

  /**
   * Re-reads the profile when the tab comes back after being away longer than
   * the proxy's refresh interval, so a role changed meanwhile (an admin
   * revoked, a service granted) shows without a reload. Quiet: no loading
   * state, and a failure other than a 401 keeps what is shown. A 401 goes
   * through the global handler like any other request. Returns whether the
   * roles lost ROLE_ADMIN.
   */
  async function refreshMeIfStale(): Promise<{ lostAdmin: boolean }> {
    if (!user.value || Date.now() - meRequestedAt < ME_MAX_AGE_MS) {
      return { lostAdmin: false };
    }
    // Set first: returning to a tab fires both visibilitychange and focus.
    meRequestedAt = Date.now();
    const wasAdmin = isAdmin.value;
    try {
      user.value = await $fetch<UserProfile>("/api/user/me");
    } catch {
      return { lostAdmin: false };
    }
    return { lostAdmin: wasAdmin && !isAdmin.value };
  }

  /**
   * Checks the session once per page load, not per navigation: an expired
   * session shows as a 401 on whatever request comes next, which the global
   * handler (plugins/auth-redirect.client.ts) turns into the same redirect.
   */
  async function ensureAuth(): Promise<void> {
    if (authChecked.value && user.value) return;

    // Session refresh is handled transparently by oauth2-proxy — a 401 here
    // simply means the session is gone and the user must sign in again.
    await fetchMe();

    authChecked.value = true;

    if (!user.value) redirectToLogin();
  }

  /** Back to the page that was asked for after signing in again. */
  function redirectToLogin(): void {
    if (redirecting || !import.meta.client) return;
    redirecting = true;
    // Come back to the page that was asked for (a deep link like /ai, or the
    // link in a notification) instead of the dashboard.
    window.location.replace(
      `/login?rd=${encodeURIComponent(window.location.href)}`,
    );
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
    servicesLoading: readonly(servicesLoading),
    servicesLoaded: readonly(servicesLoaded),
    servicesFailed: readonly(servicesFailed),
    isAuthenticated,
    isAdmin,
    loading: readonly(loading),
    error: readonly(error),
    authChecked: readonly(authChecked),
    fetchMe,
    loadServices,
    ensureAuth,
    refreshMeIfStale,
    redirectToLogin,
    invalidateAuth,
    logout,
  };
}
