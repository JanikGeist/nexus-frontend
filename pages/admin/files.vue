<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})

interface AdminUser {
  id: string
  idp_id: string  // Keycloak sub — kept for display/reference only
  username: string
  email: string
  first_name: string | null
  last_name: string | null
  roles: string[]
}

const selectedUser = ref<AdminUser | null>(null)

function displayName(user: AdminUser): string {
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ')
  return name || user.username
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">
        Files — Admin
      </h1>
      <UButton to="/admin" variant="ghost" size="sm">
        Back to Admin
      </UButton>
    </div>

    <div v-if="!selectedUser">
      <p class="text-sm text-gray-500 mb-4">
        Select a user to browse their files.
      </p>
      <FilesAdminUserPicker @select="selectedUser = $event" />
    </div>

    <template v-else>
      <div class="flex items-center gap-3 mb-4">
        <UButton
          variant="ghost"
          size="sm"
          icon="i-lucide-arrow-left"
          @click="selectedUser = null"
        >
          Back to user list
        </UButton>
        <span class="text-sm text-gray-500">
          Browsing: <strong>{{ displayName(selectedUser) }}</strong>
        </span>
      </div>
      <!-- :key forces full remount and state reset when switching users -->
      <FilesFileBrowser
        :key="selectedUser.id"
        mode="admin"
        :user-id="selectedUser.id"
        :readonly="true"
        :root-label="`${displayName(selectedUser)}'s Files`"
      />
    </template>
  </div>
</template>
