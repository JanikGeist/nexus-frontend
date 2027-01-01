<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { RecipePage, RecipeSort } from "~/composables/meals.types";

const PAGE_SIZE = 24;

const { listRecipes } = useMeals();
const toast = useToast();
const route = useRoute();
const router = useRouter();

// Search, sort and page live in the query string, so they survive a reload
// and the back button.
const q = ref(typeof route.query.q === "string" ? route.query.q : "");
const sort = ref<RecipeSort>(
  route.query.sort === "title" ? "title" : "updated",
);
const page = ref(Math.max(1, Number(route.query.page) || 1));

const result = ref<RecipePage | null>(null);
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    result.value = await listRecipes({
      q: q.value.trim() || undefined,
      sort: sort.value,
      page: page.value,
      pageSize: PAGE_SIZE,
    });
  } catch (err: unknown) {
    toast.add({
      title: "Could not load recipes",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

function syncQuery() {
  router.replace({
    query: {
      ...(q.value.trim() ? { q: q.value.trim() } : {}),
      ...(sort.value !== "updated" ? { sort: sort.value } : {}),
      ...(page.value > 1 ? { page: String(page.value) } : {}),
    },
  });
}

let debounce: ReturnType<typeof setTimeout> | undefined;
watch(q, () => {
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    page.value = 1;
    syncQuery();
    load();
  }, 300);
});
watch(sort, () => {
  page.value = 1;
  syncQuery();
  load();
});
watch(page, () => {
  syncQuery();
  load();
});

onMounted(load);
onBeforeUnmount(() => clearTimeout(debounce));

const sortOptions = [
  { label: "Recently updated", value: "updated" },
  { label: "A–Z", value: "title" },
];

const searching = computed(() => q.value.trim() !== "");
</script>

<template>
  <div>
    <div class="flex flex-col sm:flex-row gap-3 mb-6">
      <UInput
        v-model="q"
        icon="i-lucide-search"
        placeholder="Search recipes or ingredients"
        class="flex-1"
        :maxlength="200"
      />
      <USelect v-model="sort" :items="sortOptions" class="sm:w-48" />
      <UButton
        to="/meals/recipes/new"
        icon="i-lucide-plus"
        class="justify-center"
      >
        New recipe
      </UButton>
    </div>

    <div v-if="loading && !result" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>

    <div
      v-else-if="result && result.items.length === 0"
      class="text-center py-16"
    >
      <UIcon
        name="i-lucide-book-open"
        class="w-10 h-10 text-gray-300 dark:text-gray-700 mx-auto mb-3"
      />
      <template v-if="searching">
        <p class="font-medium mb-1">No recipes match "{{ q.trim() }}"</p>
        <p class="text-sm text-gray-500">
          The search looks at titles and ingredient names.
        </p>
      </template>
      <template v-else>
        <p class="font-medium mb-1">No recipes yet</p>
        <p class="text-sm text-gray-500 mb-4">
          Your recipes will show up here.
        </p>
        <UButton to="/meals/recipes/new" icon="i-lucide-plus">
          New recipe
        </UButton>
      </template>
    </div>

    <template v-else-if="result">
      <div
        class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        :class="{ 'opacity-60': loading }"
      >
        <NuxtLink
          v-for="recipe in result.items"
          :key="recipe.id"
          :to="`/meals/recipes/${recipe.id}`"
          class="block"
        >
          <UCard
            class="h-full hover:ring-2 hover:ring-primary-500 transition-shadow cursor-pointer overflow-hidden"
            :ui="{ body: 'p-0 sm:p-0' }"
          >
            <div
              class="h-40 bg-gray-100 dark:bg-gray-800 flex items-center justify-center"
              data-card-cover
            >
              <img
                v-if="recipe.thumbnailUrl"
                :src="recipe.thumbnailUrl"
                :alt="recipe.title"
                loading="lazy"
                class="w-full h-full object-cover"
              />
              <UIcon
                v-else
                name="i-lucide-chef-hat"
                class="w-10 h-10 text-gray-300 dark:text-gray-600"
              />
            </div>
            <div class="p-4 sm:p-6">
              <h2
                class="font-medium line-clamp-2"
                :class="recipe.excerpt ? 'mb-1' : 'mb-3'"
              >
                {{ recipe.title }}
              </h2>
              <p
                v-if="recipe.excerpt"
                class="text-sm text-gray-500 dark:text-gray-400 line-clamp-2 mb-3"
                data-card-excerpt
              >
                {{ recipe.excerpt }}
              </p>
              <div class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-500">
                <span class="flex items-center gap-1">
                  <UIcon name="i-lucide-flame" class="w-4 h-4" />
                  {{ formatAmount(recipe.kcalPerPortion) }} kcal / portion
                </span>
                <span class="flex items-center gap-1">
                  <UIcon name="i-lucide-users" class="w-4 h-4" />
                  {{ recipe.basePortions }}
                  {{ recipe.basePortions === 1 ? "portion" : "portions" }}
                </span>
                <span
                  v-if="recipe.timeMinutes !== null"
                  class="flex items-center gap-1"
                >
                  <UIcon name="i-lucide-clock" class="w-4 h-4" />
                  {{ recipe.timeMinutes }} min
                </span>
              </div>
            </div>
          </UCard>
        </NuxtLink>
      </div>

      <div v-if="result.total > PAGE_SIZE" class="flex justify-center mt-6">
        <UPagination
          v-model:page="page"
          :total="result.total"
          :items-per-page="PAGE_SIZE"
        />
      </div>
    </template>
  </div>
</template>
