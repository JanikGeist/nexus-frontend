import { apiErrorMessage } from "~/utils/apiError";
import type { InjectionKey, Ref } from "vue";
import type {
  AiApproval,
  AiConnection,
  ConnectSetup,
  RiskAcknowledgment,
} from "~/composables/useConnectedAi";

// State the Connected AI tabs share: loaded once by the parent page (pages/ai.vue),
// which keeps it current so the banner and the tab badges are right on every tab.

export interface ConnectedAiState {
  setup: Ref<ConnectSetup | null>;
  notice: Ref<RiskAcknowledgment | null>;
  connections: Ref<AiConnection[]>;
  approvals: Ref<AiApproval[]>;
  loaded: Ref<boolean>;
  loadError: Ref<string | null>;
  refreshConnections: () => Promise<void>;
  refreshApprovals: () => Promise<void>;
}

const KEY: InjectionKey<ConnectedAiState> = Symbol("connected-ai");

/** Called by the parent page only: loads everything and keeps it current. */
export function provideConnectedAiState(): ConnectedAiState {
  const api = useConnectedAi();
  const { user } = useAuth();
  const { subscribe } = useRealtime();

  const state: ConnectedAiState = {
    setup: ref(null),
    notice: ref(null),
    connections: ref([]),
    approvals: ref([]),
    loaded: ref(false),
    loadError: ref(null),
    refreshConnections: async () => {
      state.connections.value = (await api.fetchConnections()).items;
    },
    refreshApprovals: async () => {
      state.approvals.value = (await api.fetchApprovals()).items;
    },
  };

  async function load() {
    try {
      const [s, n, c, a] = await Promise.all([
        api.fetchSetup(),
        api.fetchAcknowledgment(),
        api.fetchConnections(),
        api.fetchApprovals(),
      ]);
      state.setup.value = s;
      state.notice.value = n;
      state.connections.value = c.items;
      state.approvals.value = a.items;
      state.loadError.value = null;
    } catch (err) {
      state.loadError.value = apiErrorMessage(err);
    } finally {
      state.loaded.value = true;
    }
  }

  // A new agent shows up the moment it first calls Nexus; polling means the user
  // doesn't have to reload to confirm it. Approvals also arrive live.
  let timer: ReturnType<typeof setInterval> | undefined;
  let unsubscribe: (() => void) | undefined;
  onMounted(() => {
    void load();
    timer = setInterval(async () => {
      try {
        await Promise.all([
          state.refreshConnections(),
          state.refreshApprovals(),
        ]);
      } catch {
        // The next tick or a reload will show the error.
      }
    }, 15_000);
  });
  watch(
    () => user.value?.idpId,
    (id) => {
      unsubscribe?.();
      unsubscribe = id
        ? subscribe(
            approvalsTopic(id),
            () => void state.refreshApprovals().catch(() => {}),
          )
        : undefined;
    },
    { immediate: true },
  );
  onUnmounted(() => {
    clearInterval(timer);
    unsubscribe?.();
  });

  provide(KEY, state);
  return state;
}

/** For the tab pages under /ai. */
export function useConnectedAiState(): ConnectedAiState {
  const state = inject(KEY);
  if (!state)
    throw new Error("useConnectedAiState() needs pages/ai.vue as parent");
  return state;
}

/** Where /ai lands: what needs the user first, then the setup for a new user. */
export function aiLandingTab(state: ConnectedAiState): string {
  if (state.approvals.value.length > 0) return "/ai/approvals";
  if (state.connections.value.some((c) => c.status === "PENDING"))
    return "/ai/agents";
  if (!state.notice.value?.accepted || state.connections.value.length === 0)
    return "/ai/setup";
  return "/ai/agents";
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
export function formatAiDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}
