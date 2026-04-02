<script setup lang="ts">
const { user, isAdmin, logout } = useAuth()

const userMenuItems = computed(() => [
  [{ label: 'Profile', icon: 'i-lucide-user', to: '/profile' }],
  [{ label: 'Logout', icon: 'i-lucide-log-out', onSelect: logout }],
])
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
            <ClientOnly>
              <UButton v-if="isAdmin" to="/admin" variant="ghost" size="sm">
                Admin
              </UButton>
            </ClientOnly>
          </nav>
        </div>
        <ClientOnly>
          <UDropdownMenu v-if="user" :items="userMenuItems">
            <UAvatar
              :src="user.avatar_url ? `/api/user${user.avatar_url}` : undefined"
              :alt="[user.first_name, user.last_name].filter(Boolean).join(' ') || user.username"
              size="sm"
              class="cursor-pointer"
            />
          </UDropdownMenu>
        </ClientOnly>
      </header>

      <main>
        <slot />
      </main>
    </UContainer>
  </UApp>
</template>
