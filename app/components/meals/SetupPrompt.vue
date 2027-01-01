<script setup lang="ts">
// Shown where planning needs meals (slots) and the user has none yet.
</script>

<template>
  <div
    class="text-center py-16 px-4 border border-dashed border-gray-200 dark:border-gray-800 rounded-lg"
    data-setup-prompt
  >
    <UIcon
      name="i-lucide-utensils-crossed"
      class="w-10 h-10 text-gray-300 dark:text-gray-700 mx-auto mb-3"
    />
    <p class="font-medium mb-1">Set up your meals to start planning</p>
    <p class="text-sm text-gray-500 mb-4">
      Add the meals of your day, like Breakfast, Lunch and Dinner, each with a
      kcal target.
    </p>
    <UButton to="/meals/settings" icon="i-lucide-settings">
      Set up meals
    </UButton>
  </div>
</template>
