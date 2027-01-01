import type { RealtimeEvent } from "~/composables/useRealtime";

interface Notification {
  id: string;
  recipientId: string;
  senderId: string | null;
  title: string;
  body: string;
  readAt: string | null;
  deletedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

interface NotificationsState {
  notifications: Notification[];
  total: number;
}

const state = reactive<NotificationsState>({
  notifications: [],
  total: 0,
});

const unreadCount = computed(
  () => state.notifications.filter((n) => !n.readAt).length,
);

/** What the inbox was last loaded with, so a resync re-reads the same view. */
let lastQuery: { filter: "all" | "unread"; page: number } = {
  filter: "all",
  page: 1,
};
let stopWatching: (() => void) | null = null;
let unsubscribe: (() => void) | null = null;
let stopWatchingStream: (() => void) | null = null;

/**
 * Drops notifications from the list and lowers the total by what was really
 * removed. A delete reaches this tab twice (the HTTP answer and the hub's
 * event, in either order); the second one finds nothing left and changes
 * nothing, so the total never drops twice.
 */
function removeFromInbox(ids: string[]) {
  const before = state.notifications.length;
  state.notifications = state.notifications.filter((n) => !ids.includes(n.id));
  state.total = Math.max(
    0,
    state.total - (before - state.notifications.length),
  );
}

/** The topic nexus-realtime lets only this user read. */
const notificationsTopic = (sub: string) => `notifications:${sub}`;

export function useNotifications() {
  const toast = useToast();
  const { user } = useAuth();
  const { subscribe, connected } = useRealtime();

  async function fetchInbox(filter: "all" | "unread" = "all", page = 1) {
    lastQuery = { filter, page };
    const data = await $fetch<{ notifications: Notification[]; total: number }>(
      "/api/notifications",
      { query: { filter, page, limit: 20 } },
    );
    state.notifications = data.notifications;
    state.total = data.total;
  }

  /** Applies one event the hub pushed for this user's inbox. */
  function onEvent(event: RealtimeEvent) {
    switch (event.type) {
      case "notification.created": {
        const notification = event["notification"] as Notification;
        if (state.notifications.find((n) => n.id === notification.id)) return;
        state.notifications.unshift(notification);
        state.total++;
        toast.add({
          title: notification.title,
          description: notification.body,
          color: "info",
        });
        return;
      }
      case "notification.read": {
        const ids = event["ids"] as string[] | null;
        const readAt = event["readAt"] as string | null;
        state.notifications.forEach((n) => {
          if (ids === null || ids.includes(n.id)) n.readAt = readAt;
        });
        return;
      }
      case "notification.deleted": {
        removeFromInbox(event["ids"] as string[]);
        return;
      }
      case "resync":
        // The stream was away and the hub could not replay what it missed.
        void fetchInbox(lastQuery.filter, lastQuery.page).catch((err) =>
          console.error("[notifications] resync failed:", err),
        );
        return;
    }
  }

  /**
   * Loads the unread notifications and follows the user's inbox live over the
   * app's one realtime stream (nothing of its own to reconnect). Safe to call
   * from several components: only the first call subscribes.
   */
  function connectStream() {
    if (stopWatching) return;
    // A hub that restarted keeps no replay buffer, so it cannot say what was
    // missed: whenever the stream comes back after having been down, read the
    // inbox again.
    let dropped = false;
    stopWatchingStream = watch(connected, (up) => {
      if (!up) {
        dropped = true;
        return;
      }
      if (dropped)
        void fetchInbox(lastQuery.filter, lastQuery.page).catch((err) =>
          console.error("[notifications] resync failed:", err),
        );
      dropped = false;
    });
    stopWatching = watch(
      () => user.value?.idpId,
      (sub) => {
        unsubscribe?.();
        unsubscribe = null;
        if (!sub) return;
        void fetchInbox(lastQuery.filter, lastQuery.page).catch((err) =>
          console.error("[notifications] initial fetch failed:", err),
        );
        unsubscribe = subscribe(notificationsTopic(sub), onEvent);
      },
      { immediate: true },
    );
  }

  function disconnectStream() {
    stopWatching?.();
    stopWatching = null;
    stopWatchingStream?.();
    stopWatchingStream = null;
    unsubscribe?.();
    unsubscribe = null;
  }

  async function markRead(id: string) {
    const updated = await $fetch<Notification>(
      `/api/notifications/${id}/read`,
      { method: "PATCH" },
    );
    const idx = state.notifications.findIndex((n) => n.id === id);
    if (idx !== -1) state.notifications[idx] = updated;
  }

  async function markUnread(id: string) {
    const updated = await $fetch<Notification>(
      `/api/notifications/${id}/unread`,
      { method: "PATCH" },
    );
    const idx = state.notifications.findIndex((n) => n.id === id);
    if (idx !== -1) state.notifications[idx] = updated;
  }

  async function markAllRead() {
    await $fetch("/api/notifications/read-all", { method: "POST" });
    state.notifications.forEach((n) => {
      if (!n.readAt) n.readAt = new Date().toISOString();
    });
  }

  async function bulkMarkRead(ids: string[]) {
    await $fetch("/api/notifications/bulk-read", {
      method: "POST",
      body: { ids },
    });
    const now = new Date().toISOString();
    state.notifications.forEach((n) => {
      if (ids.includes(n.id)) n.readAt = now;
    });
  }

  async function bulkMarkUnread(ids: string[]) {
    await $fetch("/api/notifications/bulk-unread", {
      method: "POST",
      body: { ids },
    });
    state.notifications.forEach((n) => {
      if (ids.includes(n.id)) n.readAt = null;
    });
  }

  async function bulkDelete(ids: string[]) {
    await $fetch("/api/notifications/bulk-delete", {
      method: "POST",
      body: { ids },
    });
    removeFromInbox(ids);
  }

  async function deleteNotification(id: string) {
    await $fetch(`/api/notifications/${id}`, { method: "DELETE" });
    removeFromInbox([id]);
  }

  return {
    notifications: computed(() => state.notifications),
    total: computed(() => state.total),
    unreadCount,
    fetchInbox,
    connectStream,
    disconnectStream,
    markRead,
    markUnread,
    markAllRead,
    bulkMarkRead,
    bulkMarkUnread,
    bulkDelete,
    deleteNotification,
  };
}
