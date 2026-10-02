<script setup lang="ts">
// Parent of the Meals area: header, tab bar, and the active tab's page.
// Tabs are added as their pages land (Shopping comes later).
const route = useRoute()

const tabs: { label: string, short?: string, to: string, icon: string }[] = [
  { label: 'Plan', to: '/meals/plan', icon: 'i-lucide-calendar-days' },
  { label: 'Recipes', to: '/meals/recipes', icon: 'i-lucide-book-open' },
  { label: 'My ingredients', short: 'Ingredients', to: '/meals/ingredients', icon: 'i-lucide-carrot' },
  { label: 'Settings', to: '/meals/settings', icon: 'i-lucide-settings' },
]

const isActive = (to: string) => route.path === to || route.path.startsWith(`${to}/`)
</script>

<template>
  <div>
    <div class="flex items-center gap-2 mb-4">
      <UIcon name="i-lucide-chef-hat" class="w-6 h-6 text-primary-500" />
      <h1 class="text-2xl font-bold">
        Meals
      </h1>
    </div>

    <!-- Fits without scrolling: on phones the tabs share the width, without icons
         and with short labels. -->
    <nav class="flex sm:gap-1 border-b border-gray-200 dark:border-gray-800 mb-6">
      <NuxtLink
        v-for="tab in tabs"
        :key="tab.to"
        :to="tab.to"
        class="flex flex-1 sm:flex-none items-center justify-center gap-1.5 px-1 sm:px-3 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors"
        :class="isActive(tab.to)
          ? 'border-primary-500 text-primary-600 dark:text-primary-400'
          : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'"
      >
        <UIcon :name="tab.icon" class="hidden sm:block w-4 h-4 shrink-0" />
        <span v-if="tab.short" class="sm:hidden">{{ tab.short }}</span>
        <span :class="{ 'hidden sm:inline': tab.short }">{{ tab.label }}</span>
      </NuxtLink>
    </nav>

    <NuxtPage />
  </div>
</template>
