<script setup lang="ts">
const { notifications, total, unreadCount, fetchInbox, connectStream, disconnectStream, markRead, markAllRead, deleteNotification } = useNotifications()

const loading = ref(true)
const error = ref<string | null>(null)
const filter = ref<'all' | 'unread'>('all')
const page = ref(1)

async function load() {
  loading.value = true
  error.value = null
  try {
    await fetchInbox(filter.value, page.value)
  }
  catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    error.value = e?.data?.error ?? e?.message ?? 'Failed to load'
  }
  finally {
    loading.value = false
  }
}

watch([filter, page], load)

onMounted(() => {
  load()
  connectStream()
})

onUnmounted(() => disconnectStream())

function formatDate(iso: string) {
  return new Date(iso).toLocaleString()
}
</script>

<template>
  <div class="max-w-2xl mx-auto">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">
        Inbox
        <UBadge v-if="unreadCount > 0" color="primary" class="ml-2">
          {{ unreadCount }}
        </UBadge>
      </h1>
      <div class="flex items-center gap-2">
        <USelect
          v-model="filter"
          :items="[{ label: 'All', value: 'all' }, { label: 'Unread', value: 'unread' }]"
          size="sm"
        />
        <UButton variant="ghost" size="sm" :disabled="unreadCount === 0" @click="markAllRead">
          Mark all read
        </UButton>
      </div>
    </div>

    <UAlert v-if="error" color="error" :title="error" class="mb-4" />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl text-gray-400" />
    </div>

    <template v-else>
      <div v-if="notifications.length === 0" class="text-center text-gray-400 py-12">
        No notifications
      </div>

      <ul v-else class="space-y-2">
        <li
          v-for="n in notifications"
          :key="n.id"
          class="rounded-lg border p-4 flex items-start gap-3 transition-colors"
          :class="n.readAt ? 'border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950' : 'border-primary-200 dark:border-primary-800 bg-primary-50 dark:bg-primary-950/30'"
        >
          <div class="flex-1 min-w-0">
            <p class="font-medium text-sm truncate">
              {{ n.title }}
            </p>
            <p class="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
              {{ n.body }}
            </p>
            <p class="text-xs text-gray-400 mt-1">
              {{ formatDate(n.createdAt) }}
            </p>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <UButton
              v-if="!n.readAt"
              icon="i-lucide-check"
              variant="ghost"
              size="xs"
              @click="markRead(n.id)"
            />
            <UButton
              icon="i-lucide-trash-2"
              variant="ghost"
              size="xs"
              color="error"
              @click="deleteNotification(n.id)"
            />
          </div>
        </li>
      </ul>

      <div v-if="total > 20" class="flex justify-center mt-6">
        <UPagination v-model:page="page" :total="total" :page-size="20" />
      </div>
    </template>
  </div>
</template>
