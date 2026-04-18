interface Notification {
  id: string
  recipientId: string
  senderId: string | null
  title: string
  body: string
  readAt: string | null
  deletedAt: string | null
  expiresAt: string
  createdAt: string
}

interface NotificationsState {
  notifications: Notification[]
  total: number
  unreadCount: number
}

const state = reactive<NotificationsState>({
  notifications: [],
  total: 0,
  unreadCount: 0,
})

let eventSource: EventSource | null = null

export function useNotifications() {
  const toast = useToast()

  async function fetchInbox(filter: 'all' | 'unread' = 'all', page = 1) {
    const data = await $fetch<{ notifications: Notification[]; total: number }>(
      '/api/notifications',
      { query: { filter, page, limit: 20 } },
    )
    state.notifications = data.notifications
    state.total = data.total
    state.unreadCount = data.notifications.filter((n) => !n.readAt).length
  }

  function connectStream() {
    if (eventSource) return
    eventSource = new EventSource('/api/notifications/stream')

    eventSource.onmessage = (event: MessageEvent) => {
      const notification = JSON.parse(event.data as string) as Notification
      state.notifications.unshift(notification)
      state.total++
      state.unreadCount++
      toast.add({ title: notification.title, description: notification.body, color: 'info' })
    }

    eventSource.onerror = () => {
      eventSource?.close()
      eventSource = null
      setTimeout(connectStream, 5000)
    }
  }

  function disconnectStream() {
    eventSource?.close()
    eventSource = null
  }

  async function markRead(id: string) {
    const updated = await $fetch<Notification>(`/api/notifications/${id}/read`, {
      method: 'PATCH',
    })
    const idx = state.notifications.findIndex((n) => n.id === id)
    if (idx !== -1) {
      state.notifications[idx] = updated
      state.unreadCount = state.notifications.filter((n) => !n.readAt).length
    }
  }

  async function markAllRead() {
    await $fetch('/api/notifications/read-all', { method: 'POST' })
    state.notifications.forEach((n) => {
      if (!n.readAt) n.readAt = new Date().toISOString()
    })
    state.unreadCount = 0
  }

  async function deleteNotification(id: string) {
    await $fetch(`/api/notifications/${id}`, { method: 'DELETE' })
    state.notifications = state.notifications.filter((n) => n.id !== id)
    state.total--
    state.unreadCount = state.notifications.filter((n) => !n.readAt).length
  }

  return {
    notifications: computed(() => state.notifications),
    total: computed(() => state.total),
    unreadCount: computed(() => state.unreadCount),
    fetchInbox,
    connectStream,
    disconnectStream,
    markRead,
    markAllRead,
    deleteNotification,
  }
}
