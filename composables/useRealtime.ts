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

/**
 * Consecutive stream failures tolerated before the channel gives up and asks
 * why. EventSource retries on its own — a redeploy or a dropped wifi frame
 * should not throw the viewer out of the page — so this is deliberately several
 * retries deep rather than one.
 */
const MAX_RETRIES = 5;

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
let stopped = false;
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

  function close() {
    stopHeartbeat();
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

  function reconnect() {
    if (stopped) return;
    close();
    connect();
  }

  /**
   * Retries are exhausted. An expired SSO session and a restarting service look
   * identical from an EventSource, so ask an ordinary request which it was:
   * a 401 is the session, and only that should send the viewer to /login.
   */
  async function giveUp() {
    close();
    lost.value = true;
    try {
      await $fetch("/api/chat/rooms");
    } catch (err: unknown) {
      if ((err as { statusCode?: number }).statusCode === 401)
        await navigateTo("/login");
    }
  }

  /** Tells the hub about topics this tab holds but the connection does not. */
  async function syncSubscriptions() {
    if (!connectionId || subscriptions.size === 0) return;
    try {
      await $fetch("/api/realtime/subscribe", {
        method: "POST",
        body: { connectionId, topics: [...subscriptions.keys()] },
      });
    } catch {
      // The stream is what matters; a failed subscribe is retried on the next
      // reconnect rather than escalated here.
    }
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

  function connect() {
    if (stopped || source) return;

    // Topics ride along on the GET so a reconnect is subscribed again in one
    // round trip rather than three.
    const topics = [...subscriptions.keys()].join(",");
    const es = new EventSource(
      topics
        ? `/api/realtime/stream?topics=${encodeURIComponent(topics)}`
        : "/api/realtime/stream",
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
      lost.value = false;
      retries = 0;

      void syncSubscriptions();
      stopHeartbeat();
      void beat();
      heartbeat = setInterval(() => void beat(), heartbeatMs);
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
      es.addEventListener(type, (e) =>
        dispatch((e as MessageEvent<string>).data),
      );
    }
    es.onmessage = (e: MessageEvent<string>) => dispatch(e.data);

    es.onerror = () => {
      connected.value = false;
      stopHeartbeat();
      if (stopped) return;
      if (++retries >= MAX_RETRIES) {
        void giveUp();
        return;
      }
      // Anything short of the cap is left to EventSource's own retry timer
      // (the stream sends `retry: 3000`), which is already backing off for us.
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

    if (!source) connect();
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
