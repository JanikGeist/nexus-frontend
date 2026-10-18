// Liveness for the container HEALTHCHECK, like every service's GET /health.
export default defineEventHandler(() => ({ status: "ok" }));
