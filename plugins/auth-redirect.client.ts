// An expired or revoked session answers 401 to whatever request comes next.
// Every $fetch (and so useFetch/useAsyncData) goes through this one hook, so a
// page needs no 401 handling of its own: the viewer lands on /login and comes
// back to where they were.
const PUBLIC_PATHS = ["/login", "/share/"];

export default defineNuxtPlugin(() => {
  const { redirectToLogin } = useAuth();

  globalThis.$fetch = globalThis.$fetch.create({
    onResponseError({ response }) {
      if (response.status !== 401) return;
      const path = window.location.pathname;
      if (PUBLIC_PATHS.some((p) => path.startsWith(p))) return;
      redirectToLogin();
    },
  });
});
