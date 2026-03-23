<script setup lang="ts">
const { user, isAdmin, logout } = useAuth()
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
            <UButton v-if="isAdmin" to="/admin" variant="ghost" size="sm">
              Admin
            </UButton>
          </nav>
        </div>
        <div v-if="user" class="flex items-center gap-3">
          <span class="text-sm text-gray-500">{{ user.username || user.email }}</span>
          <UButton size="sm" variant="soft" color="neutral" @click="logout">
            Logout
          </UButton>
        </div>
      </header>

      <main>
        <slot />
      </main>
    </UContainer>
  </UApp>
</template>
