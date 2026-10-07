<script setup lang="ts">
// Adds to a meal on a day (a recipe with portions, or a one-off item), or
// edits an existing entry. Suggestions rank the user's recipes by how well
// 1–3 portions fit what this meal can still take. Slide-over on desktop, full width on phones.
// `resolveSlot` materializes the week first when needed and returns the
// week slot's id for a slot index.
import { apiErrorMessage } from "~/utils/apiError";
import type {
  PlanEntry,
  RecipeSummary,
  SuggestionList,
  WeekPlan,
} from "~/composables/meals.types";
import {
  MAX_PORTIONS,
  ONE_OFF_KCAL_MAX,
  ONE_OFF_NAME_MAX_LENGTH,
} from "~/composables/meals.types";
import { DAY_NAMES, shortDate } from "~/utils/isoWeek";
import { formatKcal } from "~/utils/mealSlots";

const props = defineProps<{
  week: WeekPlan;
  day: number;
  slotIndex: number;
  /** Set: edit mode. */
  entry: PlanEntry | null;
  resolveSlot: (slotIndex: number) => Promise<string>;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ saved: [] }>();

const { listRecipes, getSuggestions, createEntry, updateEntry, deleteEntry } =
  useMeals();
const toast = useToast();

const slot = computed(() => props.week.slots[props.slotIndex]);
const slotCell = computed(
  () => props.week.totals.slots[props.slotIndex]?.[props.day - 1],
);
const dayCell = computed(() => props.week.totals.days[props.day - 1]);
const dayRemaining = computed(() =>
  dayCell.value ? dayCell.value.target - dayCell.value.kcal : 0,
);

const tabs = [
  { label: "Suggestions", value: "suggestions", icon: "i-lucide-sparkles" },
  { label: "All recipes", value: "recipes", icon: "i-lucide-book-open" },
  { label: "One-off", value: "oneoff", icon: "i-lucide-sticky-note" },
];
const tab = ref("suggestions");

// ── Suggestions ──────────────────────────────────────────────────────────────
const suggestions = ref<SuggestionList | null>(null);
const suggesting = ref(false);
/** Portions per suggested recipe, prefilled with the proposal. */
const suggestedPortions = reactive<Record<string, number>>({});

async function loadSuggestions() {
  suggestions.value = null;
  suggesting.value = true;
  try {
    const list = await getSuggestions(
      props.week.isoYear,
      props.week.isoWeek,
      props.day,
      props.slotIndex,
    );
    for (const s of list.items) suggestedPortions[s.recipeId] = s.portions;
    suggestions.value = list;
  } catch (err: unknown) {
    toast.add({
      title: "Could not load suggestions",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    suggesting.value = false;
  }
}

// ── Recipes ──────────────────────────────────────────────────────────────────
const q = ref("");
const recipes = ref<RecipeSummary[]>([]);
const searching = ref(false);
const portions = reactive<Record<string, number>>({});
let searchSeq = 0;

async function search() {
  const seq = ++searchSeq;
  searching.value = true;
  try {
    const page = await listRecipes({
      q: q.value.trim() || undefined,
      sort: "title",
      pageSize: 30,
    });
    if (seq !== searchSeq) return;
    recipes.value = page.items;
    for (const r of page.items) portions[r.id] ??= 1;
  } catch (err: unknown) {
    toast.add({
      title: "Could not search recipes",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    if (seq === searchSeq) searching.value = false;
  }
}
let debounce: ReturnType<typeof setTimeout> | undefined;
watch(q, () => {
  clearTimeout(debounce);
  debounce = setTimeout(search, 250);
});
onBeforeUnmount(() => clearTimeout(debounce));

// ── One-off ──────────────────────────────────────────────────────────────────
const oneOffName = ref("");
const oneOffKcal = ref<number | null>(null);
const oneOffError = ref("");

// ── Edit mode ────────────────────────────────────────────────────────────────
const editPortions = ref(1);
const editName = ref("");
const editKcal = ref<number | null>(null);
const editError = ref("");

watch(
  open,
  (isOpen) => {
    if (!isOpen) return;
    editError.value = "";
    oneOffError.value = "";
    if (props.entry) {
      editPortions.value = props.entry.portions ?? 1;
      editName.value = props.entry.title;
      editKcal.value = props.entry.kcal;
    } else {
      tab.value = "suggestions";
      q.value = "";
      oneOffName.value = "";
      oneOffKcal.value = null;
      loadSuggestions();
      search();
    }
  },
  { immediate: true },
);

const busy = ref(false);

async function run(action: () => Promise<unknown>, failTitle: string) {
  busy.value = true;
  try {
    await action();
    open.value = false;
    emit("saved");
  } catch (err: unknown) {
    toast.add({
      title: failTitle,
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

function addRecipe(recipeId: string, count: number) {
  return run(async () => {
    const weekSlotId = await props.resolveSlot(props.slotIndex);
    await createEntry({
      weekSlotId,
      day: props.day,
      recipeId,
      portions: count,
    });
  }, "Could not add the recipe");
}

function validOneOff(name: string, kcal: number | null): string {
  if (!name.trim()) return "Enter a name.";
  if (
    kcal === null ||
    !Number.isInteger(kcal) ||
    kcal < 0 ||
    kcal > ONE_OFF_KCAL_MAX
  ) {
    return `Enter whole kcal from 0 to ${formatKcal(ONE_OFF_KCAL_MAX)}.`;
  }
  return "";
}

function addOneOff() {
  oneOffError.value = validOneOff(oneOffName.value, oneOffKcal.value);
  if (oneOffError.value) return;
  return run(async () => {
    const weekSlotId = await props.resolveSlot(props.slotIndex);
    await createEntry({
      weekSlotId,
      day: props.day,
      oneOffName: oneOffName.value.trim(),
      oneOffKcal: oneOffKcal.value!,
    });
  }, "Could not add the item");
}

function saveEdit() {
  const e = props.entry;
  if (!e) return;
  if (e.kind === "RECIPE") {
    return run(
      () => updateEntry(e.id, { portions: editPortions.value }),
      "Could not save",
    );
  }
  const name = editName.value.trim();
  // A converted one-off may carry more kcal than can be typed; only a
  // changed value is checked and sent.
  const kcalChanged = editKcal.value !== e.kcal;
  editError.value = !name
    ? "Enter a name."
    : kcalChanged
      ? validOneOff(name, editKcal.value)
      : "";
  if (editError.value) return;
  return run(
    () =>
      updateEntry(e.id, {
        ...(name !== e.title ? { oneOffName: name } : {}),
        ...(kcalChanged ? { oneOffKcal: editKcal.value! } : {}),
      }),
    "Could not save",
  );
}

function removeEntry() {
  const e = props.entry;
  if (e) return run(() => deleteEntry(e.id), "Could not remove");
}

const title = computed(() => {
  const where = `${slot.value?.name ?? ""} · ${DAY_NAMES[props.day - 1]}, ${shortDate(props.week.days[props.day - 1]!)}`;
  return props.entry ? `Edit · ${where}` : `Add to ${where}`;
});
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="title"
    :ui="{ content: 'max-w-full sm:max-w-md' }"
  >
    <template #description>
      <span class="flex flex-wrap gap-x-3 gap-y-1 text-sm" data-panel-summary>
        <span v-if="slotCell"
          >{{ slot?.name }}: <MealsPlanBudgetBadge :cell="slotCell"
        /></span>
        <span
          >Day left:
          <strong
            class="tabular-nums"
            :class="dayRemaining < 0 ? 'text-red-600 dark:text-red-400' : ''"
            >{{ formatKcal(dayRemaining) }} kcal</strong
          ></span
        >
      </span>
    </template>

    <template #body>
      <!-- Edit -->
      <div v-if="entry" class="space-y-4" data-edit-entry>
        <template v-if="entry.kind === 'RECIPE'">
          <p class="font-medium">
            {{ entry.title }}
          </p>
          <UFormField label="Portions">
            <UInputNumber
              v-model="editPortions"
              :min="1"
              :max="MAX_PORTIONS"
              :step="1"
              class="w-36"
            />
          </UFormField>
          <p class="text-sm text-gray-500 tabular-nums">
            {{ editPortions }} × {{ formatKcal(entry.kcalPerPortion ?? 0) }} =
            <strong
              >{{
                formatKcal(editPortions * (entry.kcalPerPortion ?? 0))
              }}
              kcal</strong
            >
          </p>
          <UButton
            :to="`/meals/recipes/${entry.recipeId}`"
            variant="link"
            icon="i-lucide-external-link"
            class="px-0"
          >
            Open recipe
          </UButton>
        </template>
        <template v-else>
          <UFormField label="Name" :error="editError">
            <UInput
              v-model="editName"
              :maxlength="ONE_OFF_NAME_MAX_LENGTH"
              class="w-full"
            />
          </UFormField>
          <UFormField label="kcal">
            <UInputNumber v-model="editKcal" :min="0" :step="10" class="w-36" />
          </UFormField>
        </template>
      </div>

      <!-- Add -->
      <div v-else>
        <UTabs
          v-model="tab"
          :items="tabs"
          :content="false"
          class="mb-4"
          :ui="{ leadingIcon: 'hidden sm:inline-flex' }"
        />

        <div v-if="tab === 'suggestions'" data-tab-suggestions>
          <div v-if="suggesting" class="flex justify-center py-6">
            <UIcon
              name="i-lucide-loader-circle"
              class="animate-spin text-xl text-gray-400"
            />
          </div>
          <template v-else-if="suggestions">
            <p class="text-sm mb-3" data-suggestion-target>
              Aims at
              <strong class="tabular-nums"
                >{{ formatKcal(suggestions.targetKcal) }} kcal</strong
              >
              <span v-if="suggestions.reservedKcal > 0" class="text-gray-500">
                · keeps {{ formatKcal(suggestions.reservedKcal) }} kcal for the
                day's other meals
              </span>
            </p>
            <p
              v-if="suggestions.items.length === 0"
              class="text-sm text-gray-500 py-4 text-center"
            >
              No recipes with kcal yet. Add one to get suggestions.
            </p>
            <ul v-else class="divide-y divide-gray-100 dark:divide-gray-800">
              <li
                v-for="s in suggestions.items"
                :key="s.recipeId"
                class="py-2.5 flex items-center gap-2"
                data-suggestion
              >
                <div class="flex-1 min-w-0">
                  <p class="font-medium truncate">
                    {{ s.title }}
                  </p>
                  <p class="text-xs text-gray-500 tabular-nums">
                    {{ suggestedPortions[s.recipeId] }} ×
                    {{ formatKcal(s.kcalPerPortion) }} =
                    <strong
                      >{{
                        formatKcal(
                          (suggestedPortions[s.recipeId] ?? 1) *
                            s.kcalPerPortion,
                        )
                      }}
                      kcal</strong
                    >
                  </p>
                  <div
                    v-if="s.inBand || s.plannedThisWeek > 0"
                    class="flex flex-wrap gap-1 mt-1"
                  >
                    <span
                      v-if="s.inBand"
                      class="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] bg-green-50 text-green-700 dark:bg-green-950/50 dark:text-green-300"
                      data-in-band
                    >
                      <UIcon name="i-lucide-check" class="w-3 h-3" />Fits
                    </span>
                    <span
                      v-if="s.plannedThisWeek > 0"
                      class="rounded px-1.5 py-0.5 text-[11px] bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                      data-planned-badge
                    >
                      Planned {{ s.plannedThisWeek }}× this week
                    </span>
                  </div>
                </div>
                <UInputNumber
                  v-model="suggestedPortions[s.recipeId]"
                  :min="1"
                  :max="MAX_PORTIONS"
                  :step="1"
                  size="sm"
                  class="w-24"
                  :aria-label="`Portions of ${s.title}`"
                />
                <UButton
                  size="sm"
                  :loading="busy"
                  :aria-label="`Add ${s.title}`"
                  @click="
                    addRecipe(
                      s.recipeId,
                      suggestedPortions[s.recipeId] ?? s.portions,
                    )
                  "
                >
                  Add
                </UButton>
              </li>
            </ul>
          </template>
        </div>

        <div v-else-if="tab === 'recipes'" data-tab-recipes>
          <UInput
            v-model="q"
            icon="i-lucide-search"
            placeholder="Search your recipes"
            class="w-full mb-3"
            autofocus
            aria-label="Search recipes"
          />
          <div
            v-if="searching && recipes.length === 0"
            class="flex justify-center py-6"
          >
            <UIcon
              name="i-lucide-loader-circle"
              class="animate-spin text-xl text-gray-400"
            />
          </div>
          <p
            v-else-if="recipes.length === 0"
            class="text-sm text-gray-500 py-4 text-center"
          >
            {{ q ? "No recipe matches." : "No recipes yet." }}
          </p>
          <ul v-else class="divide-y divide-gray-100 dark:divide-gray-800">
            <li
              v-for="r in recipes"
              :key="r.id"
              class="py-2.5 flex items-center gap-2"
              data-recipe-option
            >
              <div class="flex-1 min-w-0">
                <p class="font-medium truncate">
                  {{ r.title }}
                </p>
                <p class="text-xs text-gray-500 tabular-nums">
                  {{ formatKcal(r.kcalPerPortion) }} kcal / portion ·
                  <strong
                    >{{
                      formatKcal(r.kcalPerPortion * (portions[r.id] ?? 1))
                    }}
                    kcal</strong
                  >
                </p>
              </div>
              <UInputNumber
                v-model="portions[r.id]"
                :min="1"
                :max="MAX_PORTIONS"
                :step="1"
                size="sm"
                class="w-24"
                :aria-label="`Portions of ${r.title}`"
              />
              <UButton
                size="sm"
                :loading="busy"
                :aria-label="`Add ${r.title}`"
                @click="addRecipe(r.id, portions[r.id] ?? 1)"
              >
                Add
              </UButton>
            </li>
          </ul>
        </div>

        <form
          v-else
          class="space-y-4"
          data-tab-oneoff
          @submit.prevent="addOneOff"
        >
          <UFormField label="Name" :error="oneOffError">
            <UInput
              v-model="oneOffName"
              :maxlength="ONE_OFF_NAME_MAX_LENGTH"
              placeholder="e.g. Apple, Coffee with milk"
              class="w-full"
              aria-label="One-off name"
            />
          </UFormField>
          <UFormField label="kcal">
            <UInputNumber
              v-model="oneOffKcal"
              :min="0"
              :max="ONE_OFF_KCAL_MAX"
              :step="10"
              class="w-36"
              aria-label="One-off kcal"
            />
          </UFormField>
          <UButton type="submit" icon="i-lucide-plus" :loading="busy">
            Add item
          </UButton>
        </form>
      </div>
    </template>

    <template v-if="entry" #footer>
      <div class="flex justify-between gap-2 w-full">
        <UButton
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          :disabled="busy"
          @click="removeEntry"
        >
          Remove
        </UButton>
        <UButton :loading="busy" @click="saveEdit"> Save </UButton>
      </div>
    </template>
  </USlideover>
</template>
