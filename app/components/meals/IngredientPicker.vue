<script setup lang="ts">
// Combobox over the global catalog and the user's own ingredients. Global
// matches come first (the API ranks them); if nothing fits, the typed name can
// be created as a private ingredient on the spot.
import { apiErrorMessage } from "~/utils/apiError";
import type {
  IngredientHit,
  PickedIngredient,
} from "~/composables/meals.types";

const props = withDefaults(
  defineProps<{
    modelValue: PickedIngredient | null;
    /** 'global' limits the picker to the catalog and offers no inline creation. */
    scope?: "all" | "global";
  }>(),
  { scope: "all" },
);
const emit = defineEmits<{
  "update:modelValue": [value: PickedIngredient | null];
}>();

const { searchIngredients, createIngredient, myIngredients } = useMeals();
const toast = useToast();

const searchTerm = ref("");
// Controlled, so a pick closes the menu even when focus then moves on
// programmatically (the combobox only dismisses on an outside pointer-down).
const open = ref(false);
const hits = ref<IngredientHit[]>([]);
const loading = ref(false);

let debounce: ReturnType<typeof setTimeout> | undefined;
let requestNo = 0;
watch(searchTerm, (term) => {
  clearTimeout(debounce);
  debounce = setTimeout(async () => {
    const mine = ++requestNo;
    loading.value = true;
    try {
      const result = await searchIngredients({
        q: term.trim() || undefined,
        scope: props.scope,
        limit: 20,
      });
      if (mine === requestNo) hits.value = result;
    } catch {
      if (mine === requestNo) hits.value = [];
    } finally {
      if (mine === requestNo) loading.value = false;
    }
  }, 200);
});
onBeforeUnmount(() => clearTimeout(debounce));

type IngredientItem = PickedIngredient & { label: string; suffix?: string };
type Item = IngredientItem | { type: "label"; label: string };

const toItem = (h: IngredientHit | PickedIngredient): IngredientItem => ({
  id: h.id,
  name: h.name,
  scope: h.scope,
  defaultUnit: h.defaultUnit,
  label: h.name,
  ...("nameDe" in h && h.nameDe && h.nameDe !== h.name
    ? { suffix: h.nameDe }
    : {}),
});

const items = computed<Item[][]>(() => {
  const catalog = hits.value.filter((h) => h.scope === "GLOBAL").map(toItem);
  const own = hits.value.filter((h) => h.scope === "PRIVATE").map(toItem);
  const groups: Item[][] = [];
  if (catalog.length)
    groups.push([{ type: "label", label: "Catalog" }, ...catalog]);
  if (own.length)
    groups.push([{ type: "label", label: "My ingredients" }, ...own]);
  // Keep the current value selectable even when it isn't in the latest hits.
  if (
    props.modelValue &&
    !hits.value.some((h) => h.id === props.modelValue!.id)
  ) {
    groups.push([toItem(props.modelValue)]);
  }
  return groups;
});

const selected = computed({
  get: () => (props.modelValue ? toItem(props.modelValue) : undefined),
  set: (item) => {
    open.value = false;
    if (!item) return emit("update:modelValue", null);
    const { id, name, scope, defaultUnit } = item;
    emit("update:modelValue", { id, name, scope, defaultUnit });
  },
});

async function onCreate(name: string) {
  open.value = false;
  const clean = name.trim();
  if (!clean) return;
  try {
    const created = await createIngredient({ name: clean });
    emit("update:modelValue", {
      id: created.id,
      name: created.name,
      scope: "PRIVATE",
      defaultUnit: created.defaultUnit,
    });
    toast.add({
      title: `“${created.name}” added to your ingredients`,
      color: "success",
    });
  } catch (err: unknown) {
    // 409: it already exists among the user's own ingredients, so pick that one.
    if ((err as { statusCode?: number }).statusCode === 409) {
      const existing = (await myIngredients()).find(
        (i) => i.name.toLowerCase() === clean.toLowerCase(),
      );
      if (existing) {
        emit("update:modelValue", {
          id: existing.id,
          name: existing.name,
          scope: "PRIVATE",
          defaultUnit: existing.defaultUnit,
        });
        return;
      }
    }
    toast.add({
      title: "Could not create the ingredient",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}
</script>

<template>
  <UInputMenu
    v-model="selected"
    v-model:open="open"
    v-model:search-term="searchTerm"
    :items="items"
    :loading="loading"
    ignore-filter
    open-on-focus
    :create-item="scope === 'all' && searchTerm.trim() ? 'always' : false"
    placeholder="Ingredient"
    icon="i-lucide-search"
    class="w-full"
    @create="onCreate"
  >
    <template #item-trailing="{ item }">
      <span
        v-if="'suffix' in item && item.suffix"
        class="text-xs text-gray-400"
        >{{ item.suffix }}</span
      >
      <UIcon
        v-else-if="'scope' in item && item.scope === 'PRIVATE'"
        name="i-lucide-user"
        class="w-3.5 h-3.5 text-gray-400"
      />
    </template>
    <template #create-item-label="{ item }">
      Create “{{ item }}” as my ingredient
    </template>
    <template #content-bottom>
      <MealsBlsCredit
        class="px-2 py-1.5 border-t border-gray-100 dark:border-gray-800"
      />
    </template>
    <template #empty>
      {{ searchTerm.trim() ? "No match" : "Type to search" }}
    </template>
  </UInputMenu>
</template>
