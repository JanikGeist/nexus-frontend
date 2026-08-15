<script setup lang="ts">
const { user, isAdmin, logout } = useAuth()
const { notifications, unreadCount, connectStream, disconnectStream, markAllRead } = useNotifications()

const unreadPreview = computed(() =>
  notifications.value.filter((n) => !n.readAt).slice(0, 3),
)

const bellSnapshot = ref<typeof notifications.value>([])

function onBellOpen(open: boolean) {
  if (open) {
    bellSnapshot.value = [...unreadPreview.value]
    if (unreadCount.value > 0) markAllRead()
  }
}

const userMenuItems = computed(() => [
  [
    { label: 'Profile', icon: 'i-lucide-user', to: '/profile' },
    { label: 'Settings', icon: 'i-lucide-settings', to: '/settings' },
  ],
  [{ label: 'Logout', icon: 'i-lucide-log-out', onSelect: logout }],
])

onMounted(() => connectStream())
onUnmounted(() => disconnectStream())
</script>

<template>
  <UApp>
    <UContainer>
      <header class="flex items-center justify-between py-4 border-b border-gray-200 dark:border-gray-800 mb-6">
        <div class="flex items-center gap-4">
          <NuxtLink to="/" class="text-xl font-bold">
            Nexus
          </NuxtLink>
          <nav class="flex items-center gap-2">
            <UButton to="/" variant="ghost" size="sm">
              Dashboard
            </UButton>
            <UButton to="/files" variant="ghost" size="sm">
              Files
            </UButton>
            <UButton to="/plants" variant="ghost" size="sm">
              Plants
            </UButton>
            <UButton to="/todos" variant="ghost" size="sm">
              Todos
            </UButton>
            <UButton to="/vacations" variant="ghost" size="sm">
              Vacations
            </UButton>
            <ClientOnly>
              <UButton v-if="isAdmin" to="/admin" variant="ghost" size="sm">
                Admin
              </UButton>
              <UButton to="/notifications" variant="ghost" size="sm">
                Inbox
              </UButton>
            </ClientOnly>
          </nav>
        </div>
        <ClientOnly>
          <div class="flex items-center gap-5">
            <UPopover @update:open="onBellOpen">
              <div class="relative">
                <UButton icon="i-lucide-bell" variant="ghost" size="sm" />
                <UBadge
                  v-if="unreadCount > 0"
                  :label="String(unreadCount)"
                  size="xs"
                  color="primary"
                  class="absolute -top-1 -right-1 min-w-4 h-4 flex items-center justify-center pointer-events-none"
                />
              </div>

              <template #content>
                <div class="w-80">
                  <template v-if="bellSnapshot.length > 0">
                    <NuxtLink
                      v-for="n in bellSnapshot"
                      :key="n.id"
                      to="/notifications"
                      class="flex flex-col gap-0.5 px-3 py-2.5 hover:bg-gray-50 dark:hover:bg-gray-800 rounded cursor-pointer transition-colors"
                    >
                      <p class="text-sm font-medium truncate">
                        {{ n.title || '(no title)' }}
                      </p>
                      <p v-if="n.body" class="text-xs text-gray-500 line-clamp-2">
                        {{ n.body }}
                      </p>
                    </NuxtLink>
                  </template>
                  <NuxtLink
                    v-else
                    to="/notifications"
                    class="flex items-center justify-center gap-1.5 py-4 text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
                  >
                    <UIcon name="i-lucide-inbox" class="w-4 h-4" />
                    No unread notifications
                  </NuxtLink>
                </div>
              </template>
            </UPopover>
            <UDropdownMenu v-if="user" :items="userMenuItems">
              <UAvatar
                :src="user.avatar_url ? `/api/user${user.avatar_url}` : undefined"
                :alt="[user.first_name, user.last_name].filter(Boolean).join(' ') || user.username"
                size="sm"
                class="cursor-pointer"
              />
            </UDropdownMenu>
          </div>
        </ClientOnly>
      </header>

      <main>
        <slot />
      </main>
    </UContainer>
  </UApp>
</template>
