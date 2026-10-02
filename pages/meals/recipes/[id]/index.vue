<script setup lang="ts">
import type { Recipe } from '~/composables/meals.types'
import { extractMessage } from '~/composables/useTodos'

const route = useRoute()
const { getRecipe, duplicateRecipe, deleteRecipe } = useMeals()
const toast = useToast()

const id = computed(() => String(route.params.id))
const recipe = ref<Recipe | null>(null)
const loading = ref(true)
const notFound = ref(false)

// Display only: resets to the recipe's base portions on every load.
const portions = ref(1)

async function load() {
  loading.value = true
  notFound.value = false
  try {
    recipe.value = await getRecipe(id.value)
    portions.value = recipe.value.basePortions
  } catch (err: unknown) {
    if ((err as { statusCode?: number }).statusCode === 404) notFound.value = true
    else toast.add({ title: 'Could not load the recipe', description: extractMessage(err), color: 'error' })
  } finally {
    loading.value = false
  }
}

watch(id, load)
onMounted(load)

const descriptionHtml = computed(() => renderMarkdown(recipe.value?.descriptionMd))

function lineAmount(amount: string | null): string {
  if (amount === null || !recipe.value) return ''
  return formatAmount(scaleAmount(amount, recipe.value.basePortions, portions.value))
}

// ── Actions ──────────────────────────────────────────────────────────────────
const busy = ref(false)

async function duplicate() {
  if (!recipe.value) return
  busy.value = true
  try {
    const copy = await duplicateRecipe(recipe.value.id)
    toast.add({ title: 'Recipe duplicated', color: 'success' })
    await navigateTo(`/meals/recipes/${copy.id}`)
  } catch (err: unknown) {
    toast.add({ title: 'Could not duplicate', description: extractMessage(err), color: 'error' })
  } finally {
    busy.value = false
  }
}

const deleteOpen = ref(false)

async function confirmDelete() {
  if (!recipe.value) return
  busy.value = true
  try {
    await deleteRecipe(recipe.value.id)
    deleteOpen.value = false
    toast.add({ title: 'Recipe deleted', color: 'success' })
    await navigateTo('/meals/recipes')
  } catch (err: unknown) {
    toast.add({ title: 'Could not delete', description: extractMessage(err), color: 'error' })
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <UButton to="/meals/recipes" icon="i-lucide-arrow-left" variant="ghost" size="sm" class="mb-4">
      Recipes
    </UButton>

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl text-gray-400" />
    </div>

    <div v-else-if="notFound" class="text-center py-16">
      <UIcon name="i-lucide-search-x" class="w-10 h-10 text-gray-300 dark:text-gray-700 mx-auto mb-3" />
      <p class="font-medium mb-1">
        Recipe not found
      </p>
      <p class="text-sm text-gray-500">
        It may have been deleted.
      </p>
    </div>

    <article v-else-if="recipe" class="max-w-3xl">
      <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-3">
        <h2 class="text-2xl font-bold break-words">
          {{ recipe.title }}
        </h2>
        <div class="flex gap-2 shrink-0">
          <UButton icon="i-lucide-copy" variant="outline" size="sm" :loading="busy" @click="duplicate">
            Duplicate
          </UButton>
          <UButton icon="i-lucide-trash-2" color="error" variant="outline" size="sm" :disabled="busy" @click="deleteOpen = true">
            Delete
          </UButton>
        </div>
      </div>

      <div class="flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-500 mb-6">
        <span class="flex items-center gap-1">
          <UIcon name="i-lucide-flame" class="w-4 h-4" />
          {{ formatAmount(recipe.kcalPerPortion) }} kcal / portion
        </span>
        <span class="flex items-center gap-1">
          <UIcon name="i-lucide-users" class="w-4 h-4" />
          Makes {{ recipe.basePortions }} {{ recipe.basePortions === 1 ? 'portion' : 'portions' }}
        </span>
        <span v-if="recipe.timeMinutes !== null" class="flex items-center gap-1">
          <UIcon name="i-lucide-clock" class="w-4 h-4" />
          {{ recipe.timeMinutes }} min
        </span>
      </div>

      <!-- Sanitised in renderMarkdown; client-only because DOMPurify needs a DOM. -->
      <ClientOnly>
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div v-if="descriptionHtml" class="recipe-markdown mb-8" v-html="descriptionHtml" />
      </ClientOnly>

      <section class="mb-8">
        <div class="sticky top-0 z-10 bg-white/90 dark:bg-gray-900/90 backdrop-blur py-2 flex items-center justify-between gap-3 mb-2">
          <h3 class="text-lg font-semibold">
            Ingredients
          </h3>
          <div class="flex items-center gap-2">
            <span class="text-sm text-gray-500">Portions</span>
            <UInputNumber v-model="portions" :min="1" :max="99" :step="1" size="sm" class="w-28" />
          </div>
        </div>

        <p v-if="recipe.ingredients.length === 0" class="text-sm text-gray-500">
          No ingredients listed.
        </p>
        <ul v-else class="divide-y divide-gray-100 dark:divide-gray-800">
          <li v-for="(line, i) in recipe.ingredients" :key="i" class="flex gap-3 py-2">
            <span class="w-24 shrink-0 text-right tabular-nums font-medium">
              <template v-if="line.amount !== null">{{ lineAmount(line.amount) }} {{ unitLabel(line.unit) }}</template>
              <template v-else-if="line.unit">{{ unitLabel(line.unit) }}</template>
            </span>
            <span class="min-w-0">
              <span>{{ line.name }}</span><span v-if="line.note" class="text-sm text-gray-500">, {{ line.note }}</span>
              <UIcon
                v-if="line.scope === 'PRIVATE'"
                name="i-lucide-user"
                class="w-3.5 h-3.5 ml-1 text-gray-400 align-middle"
                data-private-marker
                title="Your own ingredient"
              />
            </span>
          </li>
        </ul>
      </section>

      <section v-if="recipe.steps.length > 0">
        <h3 class="text-lg font-semibold mb-3">
          Steps
        </h3>
        <ol class="space-y-4">
          <li v-for="(step, i) in recipe.steps" :key="i" class="flex gap-3">
            <span class="flex items-center justify-center w-7 h-7 shrink-0 rounded-full bg-primary-50 dark:bg-primary-950 text-primary-600 dark:text-primary-400 text-sm font-semibold">
              {{ i + 1 }}
            </span>
            <p class="whitespace-pre-line pt-0.5">
              {{ step }}
            </p>
          </li>
        </ol>
      </section>
    </article>

    <UModal v-model:open="deleteOpen" title="Delete recipe?" :description="recipe ? `“${recipe.title}” will be deleted for good.` : ''">
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton variant="ghost" :disabled="busy" @click="deleteOpen = false">
            Cancel
          </UButton>
          <UButton color="error" :loading="busy" @click="confirmDelete">
            Delete
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>

<style scoped>
.recipe-markdown :deep(h2) { font-size: 1.125rem; font-weight: 600; margin: 1rem 0 0.5rem; }
.recipe-markdown :deep(h3) { font-weight: 600; margin: 0.75rem 0 0.25rem; }
.recipe-markdown :deep(p) { margin: 0.5rem 0; }
.recipe-markdown :deep(ul) { list-style: disc; padding-left: 1.5rem; margin: 0.5rem 0; }
.recipe-markdown :deep(ol) { list-style: decimal; padding-left: 1.5rem; margin: 0.5rem 0; }
.recipe-markdown :deep(a[href]) { color: var(--ui-primary); text-decoration: underline; }
</style>
