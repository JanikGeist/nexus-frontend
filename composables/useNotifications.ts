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

let eventSource: EventSource | null = null;

export function useNotifications() {
  const toast = useToast();

  async function fetchInbox(filter: "all" | "unread" = "all", page = 1) {
    const data = await $fetch<{ notifications: Notification[]; total: number }>(
      "/api/notifications",
      { query: { filter, page, limit: 20 } },
    );
    state.notifications = data.notifications;
    state.total = data.total;
  }

  async function connectStream() {
    if (eventSource) return;

    $fetch<{ notifications: Notification[]; total: number }>(
      "/api/notifications",
      {
        query: { filter: "unread", limit: 20 },
      },
    )
      .then((data) => {
        data.notifications.forEach((n) => {
          if (!state.notifications.find((s) => s.id === n.id))
            state.notifications.unshift(n);
        });
      })
      .catch((err) =>
        console.error("[notifications] initial fetch failed:", err),
      );

    eventSource = new EventSource("/api/notifications/stream");

    eventSource.onmessage = (event: MessageEvent) => {
      const notification = JSON.parse(event.data as string) as Notification;
      if (!state.notifications.find((n) => n.id === notification.id)) {
        state.notifications.unshift(notification);
        state.total++;
      }
      toast.add({
        title: notification.title,
        description: notification.body,
        color: "info",
      });
    };

    eventSource.onerror = () => {
      eventSource?.close();
      eventSource = null;
      setTimeout(connectStream, 5000);
    };
  }

  function disconnectStream() {
    eventSource?.close();
    eventSource = null;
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
    state.notifications = state.notifications.filter(
      (n) => !ids.includes(n.id),
    );
    state.total -= ids.length;
  }

  async function deleteNotification(id: string) {
    await $fetch(`/api/notifications/${id}`, { method: "DELETE" });
    state.notifications = state.notifications.filter((n) => n.id !== id);
    state.total--;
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
