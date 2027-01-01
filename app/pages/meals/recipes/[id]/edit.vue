<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Recipe } from "~/composables/meals.types";

const route = useRoute();
const { getRecipe } = useMeals();
const toast = useToast();

const id = computed(() => String(route.params.id));
const recipe = ref<Recipe | null>(null);
const loading = ref(true);
const notFound = ref(false);

onMounted(async () => {
  try {
    recipe.value = await getRecipe(id.value);
  } catch (err: unknown) {
    if ((err as { statusCode?: number }).statusCode === 404)
      notFound.value = true;
    else
      toast.add({
        title: "Could not load the recipe",
        description: apiErrorMessage(err),
        color: "error",
      });
  } finally {
    loading.value = false;
  }
});

async function onSaved(saved: Recipe) {
  toast.add({ title: "Recipe saved", color: "success" });
  await navigateTo(`/meals/recipes/${saved.id}`);
}
</script>

<template>
  <div>
    <UButton
      :to="`/meals/recipes/${id}`"
      icon="i-lucide-arrow-left"
      variant="ghost"
      size="sm"
      class="mb-4"
    >
      Back to recipe
    </UButton>
    <div v-if="loading" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>
    <div v-else-if="notFound" class="text-center py-16">
      <p class="font-medium">Recipe not found</p>
    </div>
    <template v-else-if="recipe">
      <h2 class="text-2xl font-bold mb-6">Edit recipe</h2>
      <MealsRecipeForm :recipe="recipe" @saved="onSaved">
        <template #cancel>
          <UButton :to="`/meals/recipes/${id}`" variant="ghost">
            Cancel
          </UButton>
        </template>
      </MealsRecipeForm>
    </template>
  </div>
</template>
