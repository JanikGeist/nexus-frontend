// The platform's live channel (/api/realtime/*).
//
// One EventSource for the whole app, not one per feature. A page subscribes to
// the topics it cares about and unsubscribes on unmount; the connection itself
// outlives all of them. That is the difference from useTripLive.ts, which owned
// a stream per trip — with several live features open at once, per-feature
// streams multiply connections for no benefit.
//
// Two directions over two plain HTTP calls: an EventSource carries events down,
// a small POST carries this viewer's heartbeat and current view up. Same-origin
// cookie auth, so there is nothing to attach to either — the browser sends
// _oauth2_proxy on the stream the same way it does on a $fetch.
//
// Client-only: EventSource does not exist during SSR, and presence for a
// server-rendered pass would be meaningless anyway.

/** Mirrors nexus-realtime's PresenceView. */
export type PresenceKind = "viewing" | "composing" | "away";

export interface PresenceMember {
  userId: string;
  username: string;
  /** All of that member's open tabs, freshest first. */
  views: { kind: PresenceKind }[];
  /** Epoch ms of their earliest live connection. */
  since: number;
}

/** Everything the hub pushes that is not presence. */
export interface RealtimeEvent {
  type: string;
  topic: string;
  actorUserId: string | null;
  [key: string]: unknown;
}

export type TopicListener = (event: RealtimeEvent) => void;

interface Subscription {
  listeners: Set<TopicListener>;
  view: PresenceKind;
}

/**
 * Module-level, so every caller shares one connection.
 *
 * Not a Nuxt `useState`: this holds an EventSource and timers, which belong to
 * one browser tab and must never be serialised into the SSR payload.
 */
let source: EventSource | null = null;
let connectionId: string | null = null;
let heartbeat: ReturnType<typeof setInterval> | null = null;
let heartbeatMs = 20_000;
let retries = 0;
/** When the current stream said `ready`, or 0 while it is not up. */
let readyAt = 0;
/** Whether a stream has been up before, so a reopen knows it may have missed something. */
let hasConnected = false;
/** Whether the stream being opened carries a cursor the hub can replay from. */
let openedWithCursor = false;
/** Declares the stream stable once it has stayed up for STABLE_MS. */
let stableTimer: ReturnType<typeof setTimeout> | null = null;
/** The subscribe call in flight; heartbeats wait for it. */
let subscribing: Promise<void> = Promise.resolve();
let stopped = false;
/** The one pending reconnect, so there is never a second one racing it. */
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
/** A reconnect was due while the tab was hidden; it happens on return. */
let waitingForVisible = false;
/**
 * The id of the last frame seen. A browser resumes with it by itself only when
 * its own EventSource reconnects; a new EventSource starts empty, so it travels
 * as `lastEventId` on the URL.
 */
let lastEventId: string | null = null;
let visibilityBound = false;
const subscriptions = new Map<string, Subscription>();
const presenceByTopic = ref<Record<string, PresenceMember[]>>({});
const connected = ref(false);
const lost = ref(false);

export function useRealtime() {
  const { user } = useAuth();

  const isSelf = (userId: string | null) =>
    !!userId && userId === user.value?.idpId;

  function stopHeartbeat() {
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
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
   * Reports each subscribed topic's view and keeps this connection off the
   * sweeper's list. A 410 means the hub no longer knows this connection (a
   * sweep, or a restart), which is a reconnect rather than an error to show.
   */
  async function beat() {
    // A hidden tab is not watching anything: no heartbeat, so the hub drops it
    // from the roster after its TTL instead of showing a viewer who is away.
    if (!connectionId || isHidden()) return;
    await subscribing;
    if (!connectionId) return;
    for (const [topic, sub] of subscriptions) {
      try {
        await $fetch("/api/realtime/presence", {
          method: "POST",
          body: { connectionId, topic, view: sub.view },
        });
      } catch (err: unknown) {
        const status =
          (err as { statusCode?: number; status?: number }).statusCode ??
          (err as { status?: number }).status;
        if (status === 410) {
          reconnect();
          return;
        }
      }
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
   * row. One timer, tracked, and cleared by close() — so an unmount, the last
   * unsubscribe or a logout never leaves a reconnect behind. A hidden tab waits
   * until it is visible instead of polling in the background.
   */
  function scheduleReconnect() {
    if (stopped || reconnectTimer || source) return;
    if (isHidden()) {
      waitingForVisible = true;
      return;
    }
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (isHidden()) waitingForVisible = true;
      else connect();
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
      await $fetch("/api/chat/rooms");
    } catch (err: unknown) {
      if ((err as { statusCode?: number }).statusCode === 401)
        await navigateTo("/login");
    }
  }

  /** Tells the hub about topics this tab holds but the connection does not. */
  function syncSubscriptions(): Promise<void> {
    if (!connectionId || subscriptions.size === 0) return Promise.resolve();
    const done = $fetch("/api/realtime/subscribe", {
      method: "POST",
      body: { connectionId, topics: [...subscriptions.keys()] },
    })
      .then(() => undefined)
      .catch(() => {
        // The stream is what matters; a failed subscribe is retried on the next
        // reconnect rather than escalated here.
      });
    // A heartbeat for a topic the hub has not subscribed yet is answered 410
    // ("unknown connection") and would tear the stream down, so beats wait.
    subscribing = subscribing.then(() => done);
    return done;
  }

  /** Keeps the newest frame id, so a stream opened later can resume from it. */
  function remember(e: MessageEvent<string>) {
    if (e.lastEventId) lastEventId = e.lastEventId;
  }

  function dispatch(raw: string) {
    let event: RealtimeEvent;
    try {
      event = JSON.parse(raw) as RealtimeEvent;
    } catch {
      return;
    }

    if (event.type === "presence") {
      const members = (event as unknown as { members: PresenceMember[] })
        .members;
      presenceByTopic.value = {
        ...presenceByTopic.value,
        [event.topic]: members,
      };
      return;
    }

    // The actor already applied this locally when their own call returned.
    if (isSelf(event.actorUserId)) return;

    for (const listener of subscriptions.get(event.topic)?.listeners ?? []) {
      listener(event);
    }
  }

  /** Hide: stop beating. Show: beat at once, and pick up a reconnect we held. */
  function onVisibilityChange() {
    if (isHidden()) {
      stopHeartbeat();
      return;
    }
    if (stopped || subscriptions.size === 0) return;
    if (!source && !reconnectTimer) {
      waitingForVisible = false;
      connect();
    } else if (connectionId) {
      stopHeartbeat();
      void beat();
      heartbeat = setInterval(() => void beat(), heartbeatMs);
    }
  }

  function connect() {
    if (stopped || source) return;
    if (!visibilityBound && typeof document !== "undefined") {
      visibilityBound = true;
      document.addEventListener("visibilitychange", onVisibilityChange);
    }
    waitingForVisible = false;

    // Topics ride along on the GET so a reconnect is subscribed again in one
    // round trip rather than three; the cursor lets the hub replay what was
    // missed (or say it cannot).
    const params = new URLSearchParams();
    const topics = [...subscriptions.keys()].join(",");
    if (topics) params.set("topics", topics);
    if (lastEventId) params.set("lastEventId", lastEventId);
    openedWithCursor = !!lastEventId;
    const query = params.toString();
    const es = new EventSource(
      query ? `/api/realtime/stream?${query}` : "/api/realtime/stream",
    );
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

      // Reopened with no cursor (no event had arrived yet, e.g. a quiet room):
      // the hub cannot replay or even say it missed anything, so every topic
      // is told to re-read. With a cursor the hub answers `missed` itself.
      if (hasConnected && !openedWithCursor) {
        for (const [topic, sub] of subscriptions) {
          for (const listener of sub.listeners) {
            listener({ type: "resync", topic, actorUserId: null });
          }
        }
      }
      hasConnected = true;

      void syncSubscriptions();
      stopHeartbeat();
      if (!isHidden()) {
        void beat();
        heartbeat = setInterval(() => void beat(), heartbeatMs);
      }
    });

    // The hub could not replay everything missed while this tab was away, so
    // the transcript on screen has a hole in it. Told rather than hidden: the
    // listener's job is to re-fetch, which is the only complete answer.
    es.addEventListener("missed", (e) => {
      const data = JSON.parse((e as MessageEvent<string>).data) as {
        topics: string[];
      };
      for (const topic of data.topics) {
        for (const listener of subscriptions.get(topic)?.listeners ?? []) {
          listener({ type: "resync", topic, actorUserId: null });
        }
      }
    });

    // Access to one topic ended. The rest of the connection is still good, so
    // this drops the topic rather than the stream.
    es.addEventListener("revoked", (e) => {
      const data = JSON.parse((e as MessageEvent<string>).data) as {
        topic: string;
      };
      for (const listener of subscriptions.get(data.topic)?.listeners ?? []) {
        listener({ type: "revoked", topic: data.topic, actorUserId: null });
      }
      subscriptions.delete(data.topic);
    });

    for (const type of HUB_EVENTS) {
      es.addEventListener(type, (e) => {
        remember(e as MessageEvent<string>);
        dispatch((e as MessageEvent<string>).data);
      });
    }
    es.onmessage = (e: MessageEvent<string>) => {
      remember(e);
      dispatch(e.data);
    };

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
        // The browser is about to retry on its own; a background tab waits.
        es.close();
        source = null;
        waitingForVisible = true;
      }
      // Otherwise the browser retries by itself (`retry: 3000`), cursor included.
    };
  }

  /**
   * Subscribes to a topic for as long as the caller wants it.
   *
   * Returns the unsubscribe function. Reference-counted per topic, so two
   * components watching the same room do not unsubscribe each other.
   */
  function subscribe(topic: string, listener: TopicListener): () => void {
    stopped = false;
    let sub = subscriptions.get(topic);
    if (!sub) {
      sub = { listeners: new Set(), view: "viewing" };
      subscriptions.set(topic, sub);
    }
    sub.listeners.add(listener);

    if (!source && !reconnectTimer && !waitingForVisible) connect();
    else void syncSubscriptions();

    return () => {
      const current = subscriptions.get(topic);
      if (!current) return;
      current.listeners.delete(listener);
      if (current.listeners.size > 0) return;

      subscriptions.delete(topic);
      if (connectionId) {
        void $fetch("/api/realtime/unsubscribe", {
          method: "POST",
          body: { connectionId, topics: [topic] },
        }).catch(() => {
          // The hub drops it when the connection goes anyway.
        });
      }
      if (subscriptions.size === 0) {
        stopped = true;
        lastEventId = null;
        close();
      }
    };
  }

  /**
   * Tells a topic what this viewer is doing. Cheap to call repeatedly — a
   * repeat of the current view is dropped before it reaches the network.
   */
  function setView(topic: string, view: PresenceKind) {
    const sub = subscriptions.get(topic);
    if (!sub || sub.view === view) return;
    sub.view = view;
    void beat();
  }

  /** Who is present in a topic, excluding this viewer. */
  function othersIn(topic: string): PresenceMember[] {
    return (presenceByTopic.value[topic] ?? []).filter(
      (m) => !isSelf(m.userId),
    );
  }

  /** Who in a topic has an unsent draft — what "is typing…" renders from. */
  function composersIn(topic: string): PresenceMember[] {
    return othersIn(topic).filter((m) =>
      m.views.some((v) => v.kind === "composing"),
    );
  }

  return {
    connected,
    lost,
    subscribe,
    setView,
    othersIn,
    composersIn,
    presenceByTopic,
  };
}

/**
 * The named frames the hub sends. `presence` is handled here too, since it
 * carries the whole roster and is never a re-fetch cue.
 */
const HUB_EVENTS = [
  "presence",
  "message.created",
  "message.updated",
  "message.deleted",
  "message.read",
  "room.renamed",
  "room.members.changed",
  "room.deleted",
  "approval.created",
  "approval.decided",
  "approval.used",
];

/** "Ana", "Ana and Bo", "Ana and 3 others" — for a presence label. */
export function presenceLabel(members: PresenceMember[]): string {
  const names = members.map((m) => m.username);
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]} and ${names.length - 1} others`;
}
