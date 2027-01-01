<script setup lang="ts">
// Parent of the Meals area: header, tab bar, and the active tab's page.
// Tabs are added as their pages land.
const route = useRoute();

const tabs = [
  { label: "Plan", to: "/meals/plan", icon: "i-lucide-calendar-days" },
  { label: "Shopping", to: "/meals/shopping", icon: "i-lucide-shopping-cart" },
  { label: "Recipes", to: "/meals/recipes", icon: "i-lucide-book-open" },
  {
    label: "My ingredients",
    to: "/meals/ingredients",
    icon: "i-lucide-carrot",
  },
  { label: "Settings", to: "/meals/settings", icon: "i-lucide-settings" },
];

const isActive = (to: string) =>
  route.path === to || route.path.startsWith(`${to}/`);
</script>

<template>
  <div>
    <div class="flex items-center gap-2 mb-4">
      <UIcon name="i-lucide-chef-hat" class="w-6 h-6 text-primary-500" />
      <h1 class="text-2xl font-bold">Meals</h1>
    </div>

    <!-- Scrolls sideways on narrow screens, never vertically: overflow-x-auto
         would otherwise make overflow-y auto too. -->
    <nav
      class="flex gap-1 border-b border-gray-200 dark:border-gray-800 mb-6 overflow-x-auto overflow-y-hidden"
    >
      <NuxtLink
        v-for="tab in tabs"
        :key="tab.to"
        :to="tab.to"
        class="flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 whitespace-nowrap transition-colors"
        :class="
          isActive(tab.to)
            ? 'border-primary-500 text-primary-600 dark:text-primary-400'
            : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
        "
      >
        <UIcon :name="tab.icon" class="w-4 h-4" />
        {{ tab.label }}
      </NuxtLink>
    </nav>

    <NuxtPage />
  </div>
</template>
