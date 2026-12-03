// Live channel for one trip (/api/vacations/{id}/events).
//
// Two directions over two plain HTTP calls: an EventSource carries presence and
// mutations down, a small POST carries this viewer's heartbeat and current view
// up. Same-origin cookie auth, so there is nothing to attach to either — the
// browser sends _oauth2_proxy on the stream the same way it does on a $fetch.
//
// Client-only: EventSource does not exist during SSR, and presence for a
// server-rendered pass would be meaningless anyway.

/** Mirrors nexus-vacations' PresenceView. */
export type PresenceView =
  | { kind: "trip" }
  | { kind: "proposal"; id: string }
  | { kind: "comments"; id: string }
  /** In a thread with an unsent draft — what "is typing…" renders from. */
  | { kind: "composing"; id: string };

export interface PresenceMember {
  userId: string;
  username: string;
  /** All of that member's open tabs, freshest first. */
  views: PresenceView[];
  /** Epoch ms of their earliest live connection. */
  since: number;
}

/** Everything the server pushes that is not a presence snapshot. */
export interface TripLiveEvent {
  type: string;
  actorUserId: string | null;
  proposalId?: string;
  commentId?: string;
  linkId?: string;
}

/**
 * A "look at this spot" marker someone dropped on the map.
 *
 * Deliberately not a proposal and not stored anywhere: it exists for as long as
 * `expiresAt`, on the screens that were open when it was sent, and then it is
 * gone.
 */
export interface TripPing {
  id: string;
  userId: string;
  username: string;
  lat: number;
  lng: number;
  /** Epoch ms; the marker is dropped when this passes. */
  expiresAt: number;
  /** True for your own ping — shown too, as confirmation it went out. */
  isSelf: boolean;
}

export interface UseTripLiveOptions {
  /** A trip mutation landed. The caller decides what to re-fetch. */
  onEvent?: (event: TripLiveEvent) => void;
  /** The trip was deleted out from under this viewer. */
  onDeleted?: (event: TripLiveEvent) => void;
}

export function useTripLive(tripId: string, options: UseTripLiveOptions = {}) {
  const { user } = useAuth();

  const members = ref<PresenceMember[]>([]);
  const pings = ref<TripPing[]>([]);
  /** True while the stream is open and this viewer is on the roster. */
  const connected = ref(false);
  /** True once retries are exhausted: the page is stale and says so. */
  const lost = ref(false);

  let source: EventSource | null = null;
  let connectionId: string | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let heartbeatMs = 20_000;
  let retries = 0;
  /** When the current stream said `ready`, or 0 while it is not up. */
  let readyAt = 0;
  /** Declares the stream stable once it has stayed up for STABLE_MS. */
  let stableTimer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  /** The one pending reconnect, so there is never a second one racing it. */
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  /** Whether a stream has been up before, so a reopen can ask for a re-read. */
  let hasConnected = false;
  const pingTimers = new Set<ReturnType<typeof setTimeout>>();
  let view: PresenceView = { kind: "trip" };

  const isSelf = (userId: string) => userId === user.value?.idpId;

  function stopHeartbeat() {
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
  }

  function dropPing(id: string) {
    pings.value = pings.value.filter((p) => p.id !== id);
  }

  /**
   * Sends a ping.
   *
   * "throttled" is separated from "failed" because a 429 for pinging twice in a
   * breath is an ordinary outcome and not worth a toast — the marker from the
   * previous one is still on screen saying so. Anything else is worth telling
   * the sender about, since a ping that vanishes silently is indistinguishable
   * from one nobody reacted to.
   */
  async function sendPing(coords: {
    lat: number;
    lng: number;
  }): Promise<"sent" | "throttled" | "failed"> {
    try {
      await $fetch(`/api/vacations/${tripId}/ping`, {
        method: "POST",
        body: coords,
      });
      return "sent";
    } catch (err: unknown) {
      return (err as { statusCode?: number }).statusCode === 429
        ? "throttled"
        : "failed";
    }
  }

  const isHidden = () => typeof document !== "undefined" && document.hidden;

  function clearReconnectTimer() {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  function close() {
    stopHeartbeat();
    clearReconnectTimer();
    if (stableTimer) clearTimeout(stableTimer);
    stableTimer = null;
    source?.close();
    source = null;
    connectionId = null;
    connected.value = false;
  }

  /**
   * Reports the current view and keeps this connection off the sweeper's list.
   * A 410 means the server no longer knows this connection (a sweep, or a
   * restart), which is a reconnect rather than an error to show.
   */
  async function beat() {
    // A hidden tab is not watching the trip: no heartbeat, so the server drops
    // it from the roster after its TTL instead of showing a viewer who is away.
    if (!connectionId || isHidden()) return;
    try {
      await $fetch(`/api/vacations/${tripId}/presence`, {
        method: "POST",
        body: { connectionId, view },
      });
    } catch (err: unknown) {
      const status =
        (err as { statusCode?: number; status?: number }).statusCode ??
        (err as { status?: number }).status;
      if (status === 410) reconnect();
    }
  }

  /** Counts an ended stream; a long-lived one starts the series over. */
  function noteFailure() {
    if (stableTimer) clearTimeout(stableTimer);
    stableTimer = null;
    if (readyAt && Date.now() - readyAt > STABLE_MS) {
      retries = 0;
      lost.value = false;
    }
    readyAt = 0;
    retries++;
  }

  function reconnect() {
    if (stopped) return;
    noteFailure();
    close();
    scheduleReconnect();
  }

  /**
   * Opens the stream again after a delay that grows with every failure in a
   * row. One timer, tracked, and cleared by close() — so an unmount never
   * leaves a reconnect behind. A hidden tab waits until it is visible.
   */
  function scheduleReconnect() {
    if (stopped || reconnectTimer || source) return;
    // Held until the tab is visible again (onVisibilityChange opens it).
    if (isHidden()) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!isHidden()) connect();
    }, reconnectDelay(retries));
  }

  /**
   * The stream keeps failing. An expired SSO session and a restarting service
   * look identical from an EventSource, so ask an ordinary request which it
   * was: a 401 is the session, and only that should send the viewer to /login.
   * The reconnects carry on either way.
   */
  async function probeSession() {
    try {
      await $fetch(`/api/vacations/${tripId}`);
    } catch (err: unknown) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 401) await navigateTo("/login");
    }
  }

  /** Hide: stop beating. Show: beat at once, and pick up a reconnect we held. */
  function onVisibilityChange() {
    if (isHidden()) {
      stopHeartbeat();
      return;
    }
    if (stopped) return;
    if (!source && !reconnectTimer) {
      connect();
    } else if (connectionId) {
      stopHeartbeat();
      void beat();
      heartbeat = setInterval(() => void beat(), heartbeatMs);
    }
  }

  function connect() {
    if (stopped || source) return;

    const es = new EventSource(`/api/vacations/${tripId}/events`);
    source = es;

    es.addEventListener("ready", (e) => {
      const data = JSON.parse((e as MessageEvent<string>).data) as {
        connectionId: string;
        heartbeatMs: number;
      };
      connectionId = data.connectionId;
      heartbeatMs = data.heartbeatMs;
      connected.value = true;
      if (retries < LOST_AFTER) lost.value = false;
      readyAt = Date.now();
      // Stable for long enough: the series of failures is over.
      if (stableTimer) clearTimeout(stableTimer);
      stableTimer = setTimeout(() => {
        stableTimer = null;
        retries = 0;
        lost.value = false;
      }, STABLE_MS);

      // Announce the view this viewer already had before (re)connecting, so a
      // reconnect mid-thread does not silently demote them to "viewing trip".
      stopHeartbeat();
      if (!isHidden()) {
        void beat();
        heartbeat = setInterval(() => void beat(), heartbeatMs);
      }

      // This stream has no replay: whatever happened while it was down is only
      // in the trip itself, so the page is told to read it again.
      if (hasConnected) {
        options.onEvent?.({ type: "resync", actorUserId: null });
      }
      hasConnected = true;
    });

    es.addEventListener("presence", (e) => {
      const data = JSON.parse((e as MessageEvent<string>).data) as {
        members: PresenceMember[];
      };
      members.value = data.members;
    });

    // The server closes the stream when it notices access has been revoked.
    // Stop rather than reconnect: retrying would just fail the membership check.
    es.addEventListener("revoked", () => {
      stopped = true;
      close();
      lost.value = true;
    });

    es.addEventListener("ping", (e) => {
      const data = JSON.parse((e as MessageEvent<string>).data) as {
        pingId: string;
        actorUserId: string;
        username: string;
        lat: number;
        lng: number;
        ttlMs: number;
      };
      // Not filtered as a self-echo the way mutations are: seeing your own ping
      // land is the only confirmation you get that it went out.
      pings.value = [
        ...pings.value,
        {
          id: data.pingId,
          userId: data.actorUserId,
          username: data.username,
          lat: data.lat,
          lng: data.lng,
          expiresAt: Date.now() + data.ttlMs,
          isSelf: isSelf(data.actorUserId),
        },
      ];
      const timer = setTimeout(() => {
        pingTimers.delete(timer);
        dropPing(data.pingId);
      }, data.ttlMs);
      pingTimers.add(timer);
    });

    es.onmessage = (e: MessageEvent<string>) => handleEvent(e.data);
    for (const type of DOMAIN_EVENTS) {
      es.addEventListener(type, (e) =>
        handleEvent((e as MessageEvent<string>).data),
      );
    }

    es.onerror = () => {
      connected.value = false;
      stopHeartbeat();
      if (stopped || source !== es) return;
      noteFailure();
      if (retries >= LOST_AFTER) {
        lost.value = true;
        if ((retries - LOST_AFTER) % 5 === 0) void probeSession();
      }
      if (es.readyState === EventSource.CLOSED) {
        // A non-200 answer: the browser will not try again, so we do.
        source = null;
        scheduleReconnect();
      } else if (isHidden()) {
        // The server dropped a silent tab, or the link broke while hidden: the
        // browser is about to retry on its own, a background tab waits instead.
        es.close();
        source = null;
      }
      // Otherwise the browser retries by itself (`retry: 3000`).
    };
  }

  function handleEvent(raw: string) {
    let event: TripLiveEvent;
    try {
      event = JSON.parse(raw) as TripLiveEvent;
    } catch {
      return;
    }
    // The actor already applied this locally when their own call returned.
    if (event.actorUserId && isSelf(event.actorUserId)) return;
    if (event.type === "trip.deleted") {
      stopped = true;
      close();
      options.onDeleted?.(event);
      return;
    }
    options.onEvent?.(event);
  }

  /** Tells the trip what this viewer is looking at. Cheap to call repeatedly. */
  function setView(next: PresenceView) {
    if (sameView(view, next)) return;
    view = next;
    void beat();
  }

  onMounted(() => {
    document.addEventListener("visibilitychange", onVisibilityChange);
    connect();
  });
  onBeforeUnmount(() => {
    stopped = true;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    close();
    for (const timer of pingTimers) clearTimeout(timer);
    pingTimers.clear();
  });

  /** Members other than this viewer with the given proposal open, in any form. */
  function viewersOf(proposalId: string): PresenceMember[] {
    return members.value.filter(
      (m) =>
        !isSelf(m.userId) &&
        m.views.some((v) => "id" in v && v.id === proposalId),
    );
  }

  /** Members other than this viewer with an unsent draft in that thread. */
  function composersOf(proposalId: string): PresenceMember[] {
    return members.value.filter(
      (m) =>
        !isSelf(m.userId) &&
        m.views.some((v) => v.kind === "composing" && v.id === proposalId),
    );
  }

  return {
    members,
    connected,
    lost,
    pings,
    sendPing,
    setView,
    viewersOf,
    composersOf,
  };
}

/**
 * The named frames the stream sends that mean "re-read the trip".
 *
 * `presence` and `ping` are handled by their own listeners instead: they carry
 * everything they mean, so neither is worth a fetch.
 */
const DOMAIN_EVENTS = [
  "proposal.created",
  "proposal.deleted",
  "vote.changed",
  "comment.added",
  "comment.deleted",
  "comment.link.resolved",
  "trip.renamed",
  "trip.settings.changed",
  "trip.locked",
  "trip.unlocked",
  "runoff.started",
  "runoff.cancelled",
  "runoff.vote.changed",
  "trip.deleted",
  "access.changed",
];

function sameView(a: PresenceView, b: PresenceView): boolean {
  if (a.kind !== b.kind) return false;
  return "id" in a && "id" in b ? a.id === b.id : true;
}

/** "Ana", "Ana and Bo", "Ana and 3 others" — for a presence label. */
export function presenceLabel(members: PresenceMember[]): string {
  const names = members.map((m) => m.username);
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]} and ${names.length - 1} others`;
}

/** How a member's freshest view reads in a tooltip. */
export function viewLabel(member: PresenceMember): string {
  const view = member.views[0];
  switch (view?.kind) {
    case "proposal":
      return "looking at a proposal";
    case "comments":
      return "reading a thread";
    case "composing":
      return "writing a comment";
    default:
      return "viewing the trip";
  }
}
