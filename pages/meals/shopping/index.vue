<script setup lang="ts">
// Meals → Shopping: the user's one continuous list. Ticks are optimistic
// (the row moves at once, a failed request puts it back); amounts merge on
// the server. Planned meals are added from the week plan.
import { apiErrorMessage } from "~/utils/apiError";
import type { PickedIngredient, ShoppingLine } from "~/composables/meals.types";
import { SHOPPING_TEXT_MAX_LENGTH } from "~/composables/meals.types";
import { NO_UNIT, parseAmount } from "~/utils/recipeForm";
import { unitLabel, type UnitCode } from "~/utils/mealUnits";

const {
  getShopping,
  addShoppingItem,
  updateShoppingLine,
  deleteShoppingLine,
  removeTickedLines,
  clearShopping,
  units,
  ensureUnits,
} = useMeals();
const toast = useToast();

const lines = ref<ShoppingLine[]>([]);
const loading = ref(true);
const loadError = ref("");

async function load() {
  try {
    lines.value = (await getShopping()).lines;
    loadError.value = "";
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err);
  } finally {
    loading.value = false;
  }
}

// Back in the tab (e.g. the phone woke up in the shop): fetch the latest list.
// Returning to a tab fires both `visibilitychange` and `focus`, so a refresh
// that just ran (or is still running) answers the second event too.
let lastRefresh = 0;
function onVisible() {
  if (document.visibilityState !== "visible") return;
  if (Date.now() - lastRefresh < 2000) return;
  lastRefresh = Date.now();
  load();
}
onMounted(() => {
  lastRefresh = Date.now();
  load();
  ensureUnits().catch(() => {});
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onVisible);
});
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", onVisible);
  window.removeEventListener("focus", onVisible);
});

const tickedCount = computed(() => lines.value.filter((l) => l.ticked).length);

/** Server order (by name) with ticked lines moved to the bottom. */
function resort(list: ShoppingLine[]): ShoppingLine[] {
  return list
    .map((l, i) => ({ l, i }))
    .sort((a, b) => Number(a.l.ticked) - Number(b.l.ticked) || a.i - b.i)
    .map((x) => x.l);
}

// ── Tick ─────────────────────────────────────────────────────────────────────
async function toggle(line: ShoppingLine) {
  const before = lines.value;
  const ticked = !line.ticked;
  lines.value = resort(
    lines.value.map((l) => (l.id === line.id ? { ...l, ticked } : l)),
  );
  try {
    await updateShoppingLine(line.id, { ticked });
  } catch (err: unknown) {
    lines.value = before;
    toast.add({
      title: ticked ? "Could not tick it off" : "Could not untick it",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

async function remove(line: ShoppingLine) {
  try {
    await deleteShoppingLine(line.id);
    lines.value = lines.value.filter((l) => l.id !== line.id);
  } catch (err: unknown) {
    toast.add({
      title: "Could not remove it",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

// ── Add an item ──────────────────────────────────────────────────────────────
const addOpen = ref(false);
const addKind = ref<"ingredient" | "text">("ingredient");
const addTabs = [
  { label: "Ingredient", value: "ingredient" },
  { label: "Free text", value: "text" },
];
const picked = ref<PickedIngredient | null>(null);
const addAmount = ref("");
const addUnit = ref<string>(NO_UNIT);
const addText = ref("");
const addError = ref("");
const adding = ref(false);

const unitItems = computed(() => [
  { label: "—", value: NO_UNIT },
  ...units.value.map((u) => ({ label: unitLabel(u.code), value: u.code })),
]);

watch(picked, (ing) => {
  if (ing?.defaultUnit && addUnit.value === NO_UNIT)
    addUnit.value = ing.defaultUnit;
});

function openAdd() {
  picked.value = null;
  addAmount.value = "";
  addUnit.value = NO_UNIT;
  addText.value = "";
  addError.value = "";
  addOpen.value = true;
}

/** Amount + unit from the form, or an error to show. */
function readAmount(
  amountText: string,
  unit: string,
): { amount?: string; unit?: UnitCode; error?: string } {
  const raw = amountText.trim();
  if (!raw) return {};
  const amount = parseAmount(raw);
  if (!amount)
    return { error: "Enter an amount above 0 with at most 3 decimals." };
  if (unit === NO_UNIT) return { error: "An amount needs a unit." };
  return { amount, unit: unit as UnitCode };
}

async function confirmAdd() {
  addError.value = "";
  let dto;
  if (addKind.value === "text") {
    const text = addText.value.trim();
    if (!text) {
      addError.value = "Enter what to buy.";
      return;
    }
    dto = { text };
  } else {
    if (!picked.value) {
      addError.value = "Pick an ingredient.";
      return;
    }
    const a = readAmount(addAmount.value, addUnit.value);
    if (a.error) {
      addError.value = a.error;
      return;
    }
    dto = {
      ingredientId: picked.value.id,
      ...(a.amount ? { amount: a.amount, unit: a.unit } : {}),
    };
  }
  adding.value = true;
  try {
    await addShoppingItem(dto);
    addOpen.value = false;
    await load();
  } catch (err: unknown) {
    addError.value = apiErrorMessage(err);
  } finally {
    adding.value = false;
  }
}

// ── Inline amount (own items) ────────────────────────────────────────────────
const unitCodes = computed(() => units.value.map((u) => u.code));

/** Saves an amount edited in a line; the line may merge into another one. */
async function saveAmount(
  line: ShoppingLine,
  amount: string | null,
  unit: UnitCode | null,
): Promise<string | null> {
  try {
    await updateShoppingLine(line.id, { amount, unit });
    await load();
    return null;
  } catch (err: unknown) {
    return apiErrorMessage(err);
  }
}

// ── Edit a free-text item ────────────────────────────────────────────────────
const editing = ref<ShoppingLine | null>(null);
const editText = ref("");
const editError = ref("");
const saving = ref(false);
const editOpen = computed({
  get: () => editing.value !== null,
  set: (o) => {
    if (!o) editing.value = null;
  },
});

function openEditText(line: ShoppingLine) {
  editing.value = line;
  editError.value = "";
  editText.value = line.name;
}

async function confirmEdit() {
  const line = editing.value;
  if (!line) return;
  const text = editText.value.trim();
  if (!text) {
    editError.value = "Enter what to buy.";
    return;
  }
  saving.value = true;
  try {
    await updateShoppingLine(line.id, { text });
    editing.value = null;
    await load();
  } catch (err: unknown) {
    editError.value = apiErrorMessage(err);
  } finally {
    saving.value = false;
  }
}

// ── Remove ticked (instant) / clear (asks first) ─────────────────────────────
const itemsLabel = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

/** One click: the ticked rows go at once and come back if the request fails. */
async function removeTicked() {
  const before = lines.value;
  lines.value = lines.value.filter((l) => !l.ticked);
  try {
    const { removed } = await removeTickedLines();
    toast.add({ title: `Removed ${itemsLabel(removed)}`, color: "success" });
  } catch (err: unknown) {
    lines.value = before;
    toast.add({
      title: "Could not remove the ticked items",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

const clearOpen = ref(false);
const busy = ref(false);

async function confirmClear() {
  busy.value = true;
  try {
    const { removed } = await clearShopping();
    clearOpen.value = false;
    toast.add({ title: `Removed ${itemsLabel(removed)}`, color: "success" });
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Could not clear the list",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="max-w-2xl mx-auto">
    <!-- One centered column: toolbar, list and empty state. -->
    <!-- An empty list carries its own buttons in the empty state. -->
    <div v-if="lines.length > 0" class="flex items-center gap-2 mb-4">
      <UButton icon="i-lucide-plus" size="sm" data-add-item @click="openAdd">
        Add item
      </UButton>
      <div class="ml-auto flex items-center">
        <UButton
          icon="i-lucide-list-checks"
          color="neutral"
          variant="ghost"
          size="sm"
          :disabled="tickedCount === 0"
          data-remove-ticked
          @click="removeTicked"
        >
          Remove ticked ({{ tickedCount }})
        </UButton>
        <UButton
          icon="i-lucide-eraser"
          color="neutral"
          variant="ghost"
          size="sm"
          data-clear
          @click="clearOpen = true"
        >
          Clear list
        </UButton>
      </div>
    </div>

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>

    <UAlert
      v-else-if="loadError"
      color="error"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="Could not load the list"
      :description="loadError"
    />

    <div v-else-if="lines.length === 0" class="text-center py-16" data-empty>
      <UIcon
        name="i-lucide-shopping-cart"
        class="w-10 h-10 text-gray-300 dark:text-gray-700 mx-auto mb-3"
      />
      <p class="font-medium mb-1">Your list is empty</p>
      <p class="text-sm text-gray-500 mb-4">
        Add your planned meals from the plan, or add an item yourself.
      </p>
      <div class="flex flex-wrap justify-center gap-2">
        <UButton
          to="/meals/plan"
          variant="outline"
          icon="i-lucide-calendar-days"
        >
          Go to the plan
        </UButton>
        <UButton icon="i-lucide-plus" data-add-item @click="openAdd">
          Add item
        </UButton>
      </div>
    </div>

    <ul
      v-else
      class="border-t border-gray-100 dark:border-gray-800"
      data-shopping-list
    >
      <MealsShoppingLine
        v-for="line in lines"
        :key="line.id"
        :line="line"
        :units="unitCodes"
        :save-amount="(amount, unit) => saveAmount(line, amount, unit)"
        @toggle="toggle(line)"
        @edit-text="openEditText(line)"
        @remove="remove(line)"
      />
    </ul>

    <!-- Add -->
    <UModal
      v-model:open="addOpen"
      title="Add to the list"
      :ui="{ content: 'sm:max-w-md' }"
    >
      <template #body>
        <UTabs
          v-model="addKind"
          :items="addTabs"
          :content="false"
          class="mb-4"
        />
        <form class="space-y-4" data-add-form @submit.prevent="confirmAdd">
          <template v-if="addKind === 'ingredient'">
            <UFormField label="Ingredient">
              <MealsIngredientPicker v-model="picked" />
            </UFormField>
            <div class="flex gap-2">
              <UFormField label="Amount" hint="optional" class="flex-1">
                <UInput
                  v-model="addAmount"
                  inputmode="decimal"
                  placeholder="e.g. 500"
                  class="w-full"
                  aria-label="Amount"
                />
              </UFormField>
              <UFormField label="Unit" class="w-32">
                <USelect
                  v-model="addUnit"
                  :items="unitItems"
                  class="w-full"
                  aria-label="Unit"
                />
              </UFormField>
            </div>
          </template>
          <UFormField v-else label="What to buy">
            <UInput
              v-model="addText"
              :maxlength="SHOPPING_TEXT_MAX_LENGTH"
              placeholder="e.g. Dish soap"
              class="w-full"
              aria-label="Item text"
              autofocus
            />
          </UFormField>
          <p
            v-if="addError"
            class="text-sm text-red-600 dark:text-red-400"
            data-add-error
          >
            {{ addError }}
          </p>
          <div class="flex justify-end gap-2">
            <UButton
              variant="ghost"
              :disabled="adding"
              @click="addOpen = false"
            >
              Cancel
            </UButton>
            <UButton type="submit" :loading="adding"> Add </UButton>
          </div>
        </form>
      </template>
    </UModal>

    <!-- Edit a free-text item -->
    <UModal
      v-model:open="editOpen"
      :title="editing ? `Edit “${editing.name}”` : ''"
      :ui="{ content: 'sm:max-w-md' }"
    >
      <template #body>
        <form class="space-y-4" @submit.prevent="confirmEdit">
          <UFormField label="What to buy">
            <UInput
              v-model="editText"
              :maxlength="SHOPPING_TEXT_MAX_LENGTH"
              class="w-full"
              aria-label="Item text"
              autofocus
            />
          </UFormField>
          <p v-if="editError" class="text-sm text-red-600 dark:text-red-400">
            {{ editError }}
          </p>
          <div class="flex justify-end gap-2">
            <UButton variant="ghost" :disabled="saving" @click="editing = null">
              Cancel
            </UButton>
            <UButton type="submit" :loading="saving"> Save </UButton>
          </div>
        </form>
      </template>
    </UModal>

    <!-- Clear -->
    <UModal v-model:open="clearOpen" title="Clear the whole list?">
      <template #body>
        <p class="text-sm">
          This removes {{ itemsLabel(lines.length) }} from the list. Your plan
          stays as it is.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton variant="ghost" :disabled="busy" @click="clearOpen = false">
            Cancel
          </UButton>
          <UButton
            color="error"
            :loading="busy"
            data-confirm-remove
            @click="confirmClear"
          >
            Remove
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
