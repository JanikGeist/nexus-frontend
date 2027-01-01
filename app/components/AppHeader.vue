<script setup lang="ts">
// Extracted from layouts/default.vue so the wide layout can reuse it verbatim
// rather than duplicating the nav, bell and user menu.
const { user, isAdmin, logout } = useAuth();
const {
  notifications,
  unreadCount,
  connectStream,
  disconnectStream,
  markAllRead,
} = useNotifications();

const unreadPreview = computed(() =>
  notifications.value.filter((n) => !n.readAt).slice(0, 3),
);

const bellSnapshot = ref<typeof notifications.value>([]);

function onBellOpen(open: boolean) {
  if (open) {
    bellSnapshot.value = [...unreadPreview.value];
    if (unreadCount.value > 0) markAllRead();
  }
}

// One source of truth for the nav, rendered twice: inline on desktop and in the
// mobile slideover. Admin and Inbox stay out of it because they are gated on
// client-resolved auth state and must render inside ClientOnly.
const navLinks = [
  { label: "Dashboard", to: "/", icon: "i-lucide-layout-dashboard" },
  { label: "Files", to: "/files", icon: "i-lucide-folder" },
  { label: "Todos", to: "/todos", icon: "i-lucide-list-checks" },
  { label: "Vacations", to: "/vacations", icon: "i-lucide-palmtree" },
  { label: "Meals", to: "/meals", icon: "i-lucide-chef-hat" },
  { label: "Chat", to: "/chat", icon: "i-lucide-message-circle" },
];

const mobileOpen = ref(false);

// Close on navigation: NuxtLink does not unmount the slideover by itself, so it
// would otherwise stay open over the page you just moved to.
const route = useRoute();
watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false;
  },
);

const userMenuItems = computed(() => [
  [
    { label: "Profile", icon: "i-lucide-user", to: "/profile" },
    { label: "Settings", icon: "i-lucide-settings", to: "/settings" },
    { label: "Connected AI", icon: "i-lucide-bot", to: "/ai" },
  ],
  [{ label: "Logout", icon: "i-lucide-log-out", onSelect: logout }],
]);

onMounted(() => connectStream());
onUnmounted(() => disconnectStream());
</script>

<template>
  <header
    class="flex items-center justify-between py-4 border-b border-gray-200 dark:border-gray-800 mb-6"
  >
    <div class="flex items-center gap-4">
      <NuxtLink to="/" class="text-xl font-bold"> Nexus </NuxtLink>
      <!-- Hidden below md, where eight links cannot fit: they used to squeeze
           into the width, leaving unreadable, untappable targets. Phones get
           the slideover below instead. -->
      <nav class="hidden md:flex items-center gap-2 overflow-x-auto">
        <UButton
          v-for="link in navLinks"
          :key="link.to"
          :to="link.to"
          variant="ghost"
          size="sm"
        >
          {{ link.label }}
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
      <div class="flex items-center gap-3 sm:gap-5">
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
                    {{ n.title || "(no title)" }}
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
            :src="user.avatarUrl ? `/api/user${user.avatarUrl}` : undefined"
            :alt="
              [user.firstName, user.lastName].filter(Boolean).join(' ') ||
              user.username
            "
            size="sm"
            class="cursor-pointer"
          />
        </UDropdownMenu>

        <UButton
          icon="i-lucide-menu"
          variant="ghost"
          size="sm"
          class="md:hidden"
          aria-label="Open menu"
          @click="mobileOpen = true"
        />
      </div>
    </ClientOnly>

    <USlideover v-model:open="mobileOpen" title="Menu">
      <template #body>
        <nav class="flex flex-col gap-1">
          <UButton
            v-for="link in navLinks"
            :key="link.to"
            :to="link.to"
            :icon="link.icon"
            variant="ghost"
            size="lg"
            class="justify-start"
          >
            {{ link.label }}
          </UButton>
          <ClientOnly>
            <UButton
              v-if="isAdmin"
              to="/admin"
              icon="i-lucide-shield"
              variant="ghost"
              size="lg"
              class="justify-start"
            >
              Admin
            </UButton>
            <UButton
              to="/notifications"
              icon="i-lucide-inbox"
              variant="ghost"
              size="lg"
              class="justify-start"
            >
              Inbox
            </UButton>
          </ClientOnly>
        </nav>
      </template>
    </USlideover>
  </header>
</template>
