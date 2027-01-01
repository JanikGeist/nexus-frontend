<script setup lang="ts">
import type { Recipe } from "~/composables/meals.types";

const toast = useToast();

async function onSaved(recipe: Recipe) {
  toast.add({ title: "Recipe created", color: "success" });
  await navigateTo(`/meals/recipes/${recipe.id}`);
}
</script>

<template>
  <div>
    <UButton
      to="/meals/recipes"
      icon="i-lucide-arrow-left"
      variant="ghost"
      size="sm"
      class="mb-4"
    >
      Recipes
    </UButton>
    <h2 class="text-2xl font-bold mb-6">New recipe</h2>
    <MealsRecipeForm @saved="onSaved">
      <template #cancel>
        <UButton to="/meals/recipes" variant="ghost"> Cancel </UButton>
      </template>
    </MealsRecipeForm>
  </div>
</template>
