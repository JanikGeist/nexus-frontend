<script setup lang="ts">
// The user's own (private) ingredients: rename, set the default unit, replace
// with a catalog ingredient, or delete. Catalog ingredients are curated by
// admins in /admin/ingredients.
import { apiErrorMessage } from "~/utils/apiError";
import type {
  IngredientUsage,
  PickedIngredient,
  PrivateIngredient,
} from "~/composables/meals.types";
import type { UnitCode } from "~/utils/mealUnits";

const {
  myIngredients,
  updateIngredient,
  ingredientUsage,
  deleteIngredient,
  replaceIngredient,
  units,
  ensureUnits,
} = useMeals();
const toast = useToast();

const items = ref<PrivateIngredient[]>([]);
const loading = ref(true);

async function load() {
  try {
    items.value = await myIngredients();
  } catch (err: unknown) {
    toast.add({
      title: "Could not load your ingredients",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}
onMounted(() => {
  load();
  ensureUnits().catch(() => {});
});

const unitItems = computed(() => [
  { label: "—", value: NO_UNIT },
  ...units.value.map((u) => ({ label: unitLabel(u.code), value: u.code })),
]);

const recipesLabel = (n: number) => `${n} ${n === 1 ? "recipe" : "recipes"}`;

// ── Inline edit ──────────────────────────────────────────────────────────────
const editingId = ref<string | null>(null);
const editName = ref("");
const editUnit = ref<string>(NO_UNIT);
const editError = ref("");
const savingEdit = ref(false);

function startEdit(item: PrivateIngredient) {
  editingId.value = item.id;
  editName.value = item.name;
  editUnit.value = item.defaultUnit ?? NO_UNIT;
  editError.value = "";
}
function cancelEdit() {
  editingId.value = null;
}

async function saveEdit(item: PrivateIngredient) {
  const name = editName.value.trim();
  if (!name) {
    editError.value = "The name can’t be empty.";
    return;
  }
  savingEdit.value = true;
  try {
    const updated = await updateIngredient(item.id, {
      ...(name !== item.name ? { name } : {}),
      defaultUnit:
        editUnit.value === NO_UNIT ? null : (editUnit.value as UnitCode),
    });
    Object.assign(item, updated);
    editingId.value = null;
  } catch (err: unknown) {
    editError.value =
      (err as { statusCode?: number }).statusCode === 409
        ? "You already have an ingredient with that name."
        : apiErrorMessage(err);
  } finally {
    savingEdit.value = false;
  }
}

// ── Replace with a catalog ingredient ────────────────────────────────────────
const replacing = ref<PrivateIngredient | null>(null);
const replaceTarget = ref<PickedIngredient | null>(null);
const busy = ref(false);

function openReplace(item: PrivateIngredient) {
  replacing.value = item;
  replaceTarget.value = null;
}
const closeReplace = () => {
  replacing.value = null;
};
const replaceOpen = computed({
  get: () => replacing.value !== null,
  set: (open) => {
    if (!open) replacing.value = null;
  },
});

async function confirmReplace() {
  if (!replacing.value || !replaceTarget.value) return;
  busy.value = true;
  try {
    const { updatedRecipes } = await replaceIngredient(
      replacing.value.id,
      replaceTarget.value.id,
    );
    toast.add({
      title: `Replaced with “${replaceTarget.value.name}”`,
      description: `Updated ${recipesLabel(updatedRecipes)}.`,
      color: "success",
    });
    replacing.value = null;
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Could not replace the ingredient",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

// ── Delete ───────────────────────────────────────────────────────────────────
const deleting = ref<PrivateIngredient | null>(null);
const usage = ref<IngredientUsage[] | null>(null);

async function openDelete(item: PrivateIngredient) {
  deleting.value = item;
  usage.value = null;
  try {
    usage.value = await ingredientUsage(item.id);
  } catch (err: unknown) {
    toast.add({
      title: "Could not load where it is used",
      description: apiErrorMessage(err),
      color: "error",
    });
    deleting.value = null;
  }
}
const closeDelete = () => {
  deleting.value = null;
};
const deleteOpen = computed({
  get: () => deleting.value !== null,
  set: (open) => {
    if (!open) deleting.value = null;
  },
});

async function confirmDelete() {
  if (!deleting.value) return;
  busy.value = true;
  try {
    const { removedFromRecipes } = await deleteIngredient(deleting.value.id);
    toast.add({
      title: `“${deleting.value.name}” deleted`,
      description:
        removedFromRecipes > 0
          ? `Removed from ${recipesLabel(removedFromRecipes)}.`
          : undefined,
      color: "success",
    });
    deleting.value = null;
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Could not delete the ingredient",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="max-w-4xl">
    <p class="text-sm text-gray-500 mb-4">
      Ingredients you created yourself. New ones are added from the ingredient
      picker in the recipe form.
    </p>

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>

    <div v-else-if="items.length === 0" class="text-center py-16">
      <UIcon
        name="i-lucide-carrot"
        class="w-10 h-10 text-gray-300 dark:text-gray-700 mx-auto mb-3"
      />
      <p class="font-medium mb-1">No own ingredients yet</p>
      <p class="text-sm text-gray-500">
        When the catalog lacks something, create it while editing a recipe.
      </p>
    </div>

    <ul
      v-else
      class="divide-y divide-gray-100 dark:divide-gray-800 border-y border-gray-100 dark:border-gray-800"
    >
      <li v-for="item in items" :key="item.id" class="py-3" data-ingredient-row>
        <div
          v-if="editingId === item.id"
          class="flex flex-col sm:flex-row gap-2 sm:items-start"
        >
          <UFormField :error="editError" class="flex-1">
            <UInput
              v-model="editName"
              :maxlength="120"
              class="w-full"
              aria-label="Name"
              autofocus
              @keydown.enter="saveEdit(item)"
              @keydown.esc="cancelEdit"
            />
          </UFormField>
          <USelect
            v-model="editUnit"
            :items="unitItems"
            class="sm:w-32"
            aria-label="Default unit"
          />
          <div class="flex gap-1">
            <UButton
              icon="i-lucide-check"
              size="sm"
              :loading="savingEdit"
              @click="saveEdit(item)"
            >
              Save
            </UButton>
            <UButton variant="ghost" size="sm" @click="cancelEdit">
              Cancel
            </UButton>
          </div>
        </div>
        <div v-else class="flex flex-col sm:flex-row sm:items-center gap-2">
          <div class="flex-1 min-w-0">
            <p class="font-medium truncate">
              {{ item.name }}
            </p>
            <p class="text-sm text-gray-500">
              <template v-if="item.defaultUnit">
                Default unit: {{ unitLabel(item.defaultUnit) }} ·
              </template>
              Used in {{ recipesLabel(item.usageCount) }}
            </p>
          </div>
          <div class="flex gap-1 flex-wrap">
            <UButton
              icon="i-lucide-pencil"
              variant="ghost"
              size="sm"
              @click="startEdit(item)"
            >
              Edit
            </UButton>
            <UButton
              icon="i-lucide-replace"
              variant="ghost"
              size="sm"
              @click="openReplace(item)"
            >
              Replace…
            </UButton>
            <UButton
              icon="i-lucide-trash-2"
              variant="ghost"
              color="error"
              size="sm"
              @click="openDelete(item)"
            >
              Delete
            </UButton>
          </div>
        </div>
      </li>
    </ul>

    <MealsBlsCredit class="mt-6" />

    <UModal
      v-model:open="replaceOpen"
      :title="replacing ? `Replace “${replacing.name}”` : ''"
      description="Use a catalog ingredient instead. Your own ingredient is deleted afterwards."
    >
      <template #body>
        <MealsIngredientPicker v-model="replaceTarget" scope="global" />
        <p v-if="replacing && replaceTarget" class="text-sm text-gray-500 mt-3">
          {{ recipesLabel(replacing.usageCount) }} will use “{{
            replaceTarget.name
          }}” instead.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton variant="ghost" :disabled="busy" @click="closeReplace">
            Cancel
          </UButton>
          <UButton
            :disabled="!replaceTarget"
            :loading="busy"
            @click="confirmReplace"
          >
            Replace
          </UButton>
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="deleteOpen"
      :title="deleting ? `Delete “${deleting.name}”?` : ''"
    >
      <template #body>
        <div v-if="usage === null" class="flex justify-center py-4">
          <UIcon
            name="i-lucide-loader-circle"
            class="animate-spin text-xl text-gray-400"
          />
        </div>
        <p v-else-if="usage.length === 0" class="text-sm">
          It isn’t used in any recipe.
        </p>
        <template v-else>
          <p class="text-sm mb-2">
            This removes it from {{ recipesLabel(usage.length) }}. The recipes
            stay, without that line:
          </p>
          <ul class="text-sm list-disc pl-5 space-y-1" data-usage-list>
            <li v-for="u in usage" :key="u.recipeId">
              <NuxtLink
                :to="`/meals/recipes/${u.recipeId}`"
                class="text-primary-600 dark:text-primary-400 hover:underline"
                target="_blank"
              >
                {{ u.title }}
              </NuxtLink>
            </li>
          </ul>
        </template>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton variant="ghost" :disabled="busy" @click="closeDelete">
            Cancel
          </UButton>
          <UButton
            color="error"
            :disabled="usage === null"
            :loading="busy"
            @click="confirmDelete"
          >
            Delete
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
