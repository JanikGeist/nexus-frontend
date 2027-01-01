<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { DropdownMenuItem } from "@nuxt/ui";
import type { Recipe } from "~/composables/meals.types";

const route = useRoute();
const { getRecipe, duplicateRecipe, deleteRecipe, recipePlanUsage } =
  useMeals();
const toast = useToast();

const id = computed(() => String(route.params.id));
const recipe = ref<Recipe | null>(null);
const loading = ref(true);
const notFound = ref(false);

// Display only: resets to the recipe's base portions on every load.
const portions = ref(1);

async function load() {
  loading.value = true;
  notFound.value = false;
  try {
    recipe.value = await getRecipe(id.value);
    portions.value = recipe.value.basePortions;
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
}

watch(id, load);
onMounted(load);

const descriptionHtml = computed(() =>
  renderMarkdown(recipe.value?.descriptionMd),
);

function lineAmount(amount: string | null): string {
  if (amount === null || !recipe.value) return "";
  return formatAmount(
    scaleAmount(amount, recipe.value.basePortions, portions.value),
  );
}

// ── Step progress (this browser only) ────────────────────────────────────────
const progress = useStepProgress(
  computed(() => recipe.value?.id ?? null),
  computed(() => recipe.value?.steps ?? []),
);
const allDone = computed(
  () =>
    progress.total.value > 0 && progress.count.value === progress.total.value,
);

// ── Actions (⋯ menu) ─────────────────────────────────────────────────────────
const busy = ref(false);

async function duplicate() {
  if (!recipe.value) return;
  busy.value = true;
  try {
    const copy = await duplicateRecipe(recipe.value.id);
    toast.add({
      title: "Recipe duplicated",
      description: "You are looking at the copy.",
      color: "success",
      actions: [
        {
          label: "Edit copy",
          icon: "i-lucide-pencil",
          onClick: () => {
            navigateTo(`/meals/recipes/${copy.id}/edit`);
          },
        },
      ],
    });
    await navigateTo(`/meals/recipes/${copy.id}`);
  } catch (err: unknown) {
    toast.add({
      title: "Could not duplicate",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

const deleteOpen = ref(false);
const closeDelete = () => {
  deleteOpen.value = false;
};
/** Plan entries that become one-off items; null while loading or unknown. */
const planUsage = ref<number | null>(null);

watch(deleteOpen, async (open) => {
  if (!open || !recipe.value) return;
  planUsage.value = null;
  try {
    planUsage.value = (await recipePlanUsage(recipe.value.id)).entries;
  } catch {
    // The note is a courtesy; deleting works without it.
  }
});

async function confirmDelete() {
  if (!recipe.value) return;
  busy.value = true;
  try {
    await deleteRecipe(recipe.value.id);
    deleteOpen.value = false;
    toast.add({ title: "Recipe deleted", color: "success" });
    await navigateTo("/meals/recipes");
  } catch (err: unknown) {
    toast.add({
      title: "Could not delete",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

// Meta chips: translucent on the photo, solid on the tinted header.
const chipClass = computed(() =>
  recipe.value?.imageUrl
    ? "bg-white/20 text-white backdrop-blur-sm"
    : "bg-white/70 text-gray-700 dark:bg-gray-900/60 dark:text-gray-300",
);

const menuItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: "Edit",
      icon: "i-lucide-pencil",
      to: recipe.value ? `/meals/recipes/${recipe.value.id}/edit` : undefined,
    },
    {
      label: "Duplicate",
      icon: "i-lucide-copy",
      disabled: busy.value,
      onSelect: duplicate,
    },
  ],
  [
    {
      label: "Delete",
      icon: "i-lucide-trash-2",
      color: "error",
      onSelect: () => {
        deleteOpen.value = true;
      },
    },
  ],
]);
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

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>

    <div v-else-if="notFound" class="text-center py-16">
      <UIcon
        name="i-lucide-search-x"
        class="w-10 h-10 text-gray-300 dark:text-gray-700 mx-auto mb-3"
      />
      <p class="font-medium mb-1">Recipe not found</p>
      <p class="text-sm text-gray-500">It may have been deleted.</p>
    </div>

    <article v-else-if="recipe">
      <!-- Hero: the cover with the title over it, or a tinted header without one. -->
      <header
        class="relative overflow-hidden rounded-2xl"
        :class="
          recipe.imageUrl
            ? 'h-56 sm:h-72 lg:h-80 bg-gray-900'
            : 'bg-gradient-to-br from-primary-50 to-primary-100 dark:from-primary-950 dark:to-gray-900'
        "
        data-hero
      >
        <img
          v-if="recipe.imageUrl"
          :src="recipe.imageUrl"
          :alt="recipe.title"
          fetchpriority="high"
          class="absolute inset-0 w-full h-full object-cover"
        />
        <div
          v-if="recipe.imageUrl"
          class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent"
        />

        <div class="absolute top-3 right-3 z-10">
          <UDropdownMenu :items="menuItems" :content="{ align: 'end' }">
            <UButton
              icon="i-lucide-ellipsis"
              color="neutral"
              :variant="recipe.imageUrl ? 'solid' : 'ghost'"
              aria-label="Recipe actions"
              data-actions
            />
          </UDropdownMenu>
        </div>

        <div
          class="p-5 sm:p-8"
          :class="
            recipe.imageUrl ? 'absolute inset-x-0 bottom-0 text-white' : 'pr-16'
          "
        >
          <h2
            class="text-2xl sm:text-4xl font-bold break-words"
            :class="{ 'drop-shadow': recipe.imageUrl }"
          >
            {{ recipe.title }}
          </h2>
          <div class="flex flex-wrap gap-2 mt-3 text-sm">
            <span
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
              :class="chipClass"
            >
              <UIcon name="i-lucide-flame" class="w-4 h-4" />
              {{ formatAmount(recipe.kcalPerPortion) }} kcal / portion
            </span>
            <span
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
              :class="chipClass"
            >
              <UIcon name="i-lucide-users" class="w-4 h-4" />
              Makes {{ recipe.basePortions }}
              {{ recipe.basePortions === 1 ? "portion" : "portions" }}
            </span>
            <span
              v-if="recipe.timeMinutes !== null"
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
              :class="chipClass"
            >
              <UIcon name="i-lucide-clock" class="w-4 h-4" />
              {{ recipe.timeMinutes }} min
            </span>
          </div>
        </div>
      </header>

      <div
        class="grid grid-cols-1 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] gap-6 lg:gap-10 mt-6 lg:mt-8"
      >
        <!-- Ingredients: beside the steps on desktop, first on mobile. -->
        <aside class="lg:sticky lg:top-4 self-start w-full" data-ingredients>
          <div
            class="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900"
          >
            <div
              class="sticky top-0 lg:static z-10 bg-white/95 dark:bg-gray-900/95 backdrop-blur rounded-t-xl px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3"
            >
              <h3 class="font-semibold">Ingredients</h3>
              <div class="flex items-center gap-2">
                <span class="text-sm text-gray-500">Portions</span>
                <UInputNumber
                  v-model="portions"
                  :min="1"
                  :max="99"
                  :step="1"
                  size="sm"
                  class="w-28"
                />
              </div>
            </div>
            <p
              v-if="recipe.ingredients.length === 0"
              class="text-sm text-gray-500 px-4 py-4"
            >
              No ingredients listed.
            </p>
            <ul
              v-else
              class="divide-y divide-gray-100 dark:divide-gray-800 px-4"
            >
              <li
                v-for="(line, i) in recipe.ingredients"
                :key="i"
                class="flex gap-3 py-2.5"
              >
                <span class="w-20 shrink-0 text-right tabular-nums font-medium">
                  <template v-if="line.amount !== null"
                    >{{ lineAmount(line.amount) }}
                    {{ unitLabel(line.unit) }}</template
                  >
                  <template v-else-if="line.unit">{{
                    unitLabel(line.unit)
                  }}</template>
                </span>
                <span class="min-w-0">
                  <span>{{ line.name }}</span><span
                    v-if="line.note"
                    class="text-sm text-gray-500"
                    >, {{ line.note }}</span
                  >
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
          </div>
        </aside>

        <div class="min-w-0">
          <!-- Sanitised in renderMarkdown; client-only because DOMPurify needs a DOM. -->
          <ClientOnly>
            <!-- eslint-disable vue/no-v-html -- sanitized in renderMarkdown -->
            <div
              v-if="descriptionHtml"
              class="recipe-markdown mb-8 text-[15px] leading-relaxed"
              v-html="descriptionHtml"
            />
            <!-- eslint-enable vue/no-v-html -->
          </ClientOnly>

          <section v-if="recipe.steps.length > 0" data-steps>
            <div class="flex items-center justify-between gap-3 mb-2">
              <h3 class="text-lg font-semibold">Steps</h3>
              <div class="flex items-center gap-3">
                <span class="text-sm text-gray-500 tabular-nums" data-step-count
                  >{{ progress.count.value }} / {{ progress.total.value }}</span
                >
                <UButton
                  v-if="progress.count.value > 0"
                  icon="i-lucide-rotate-ccw"
                  variant="ghost"
                  size="xs"
                  data-start-over
                  @click="progress.reset()"
                >
                  Start over
                </UButton>
              </div>
            </div>
            <UProgress
              :model-value="progress.count.value"
              :max="progress.total.value"
              size="sm"
              class="mb-4"
            />

            <p
              v-if="allDone"
              class="flex items-center gap-2 text-sm text-primary-600 dark:text-primary-400 mb-3"
              data-all-done
            >
              <UIcon name="i-lucide-party-popper" class="w-4 h-4" />
              All steps done. Enjoy your meal!
            </p>

            <ol class="space-y-3">
              <li
                v-for="(step, i) in recipe.steps"
                :key="i"
                class="flex gap-3 rounded-xl border p-4 cursor-pointer select-none transition-colors"
                :class="
                  progress.isDone(i)
                    ? 'border-primary-200 dark:border-primary-900 bg-primary-50/60 dark:bg-primary-950/40'
                    : 'border-gray-200 dark:border-gray-800 hover:border-primary-300 dark:hover:border-primary-800'
                "
                role="checkbox"
                :aria-checked="progress.isDone(i)"
                tabindex="0"
                data-step
                @click="progress.toggle(i)"
                @keydown.space.prevent="progress.toggle(i)"
                @keydown.enter.prevent="progress.toggle(i)"
              >
                <span
                  class="flex items-center justify-center w-8 h-8 shrink-0 rounded-full text-sm font-semibold transition-colors"
                  :class="
                    progress.isDone(i)
                      ? 'bg-primary-500 text-white'
                      : 'bg-primary-50 dark:bg-primary-950 text-primary-600 dark:text-primary-400'
                  "
                >
                  <UIcon
                    v-if="progress.isDone(i)"
                    name="i-lucide-check"
                    class="w-4 h-4"
                  />
                  <template v-else>{{ i + 1 }}</template>
                </span>
                <p
                  class="whitespace-pre-line pt-1 transition-opacity"
                  :class="{ 'line-through opacity-50': progress.isDone(i) }"
                >
                  {{ step }}
                </p>
              </li>
            </ol>
          </section>
        </div>
      </div>
    </article>

    <UModal
      v-model:open="deleteOpen"
      title="Delete recipe?"
      :description="recipe ? `“${recipe.title}” will be deleted for good.` : ''"
    >
      <template v-if="planUsage" #body>
        <p class="text-sm" data-plan-usage>
          Used in {{ planUsage }} plan
          {{ planUsage === 1 ? "entry" : "entries" }}; they’ll be kept as
          one-off items.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton variant="ghost" :disabled="busy" @click="closeDelete">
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
