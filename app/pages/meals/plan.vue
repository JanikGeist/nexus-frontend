<script setup lang="ts">
// Meals → Plan: one ISO week (?week=2026-W41, default the current week).
// Desktop shows a 7-day grid, phones one day at a time. An unedited week
// shows the meals from Settings; the first change gives it its own copy.
import { apiErrorMessage } from "~/utils/apiError";
import type { PlanEntry, WeekPlan } from "~/composables/meals.types";
import {
  DAY_NAMES,
  currentIsoWeek,
  formatWeekParam,
  parseWeekParam,
  shiftWeek,
  todayBerlin,
  weekRange,
  type IsoWeek,
} from "~/utils/isoWeek";
import { formatKcal } from "~/utils/mealSlots";

const route = useRoute();
const router = useRouter();
const toast = useToast();
const { getWeek, materializeWeek, updateEntry, deleteEntry, clearEntries } =
  useMeals();

const selected = computed<IsoWeek>(
  () => parseWeekParam(route.query.week) ?? currentIsoWeek(),
);
const isCurrent = computed(
  () => formatWeekParam(selected.value) === formatWeekParam(currentIsoWeek()),
);
const today = todayBerlin();

function goTo(week: IsoWeek) {
  router.push({ query: { ...route.query, week: formatWeekParam(week) } });
}

const week = ref<WeekPlan | null>(null);
const loading = ref(true);
const loadError = ref("");

async function load() {
  const { isoYear, isoWeek } = selected.value;
  try {
    const w = await getWeek(isoYear, isoWeek);
    // Ignore an answer for a week the user already navigated away from.
    if (
      w.isoYear === selected.value.isoYear &&
      w.isoWeek === selected.value.isoWeek
    )
      week.value = w;
    loadError.value = "";
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err);
  } finally {
    loading.value = false;
  }
}
// Loaded in the browser only, like the other Meals pages (on the server the
// relative /api URL doesn't reach nexus-meals).
onMounted(load);
watch(selected, () => {
  loading.value = true;
  week.value = null;
  load();
});

/** The week, materialized first if nobody has edited it yet. */
async function ensure(): Promise<WeekPlan> {
  if (week.value?.materialized) return week.value;
  const { isoYear, isoWeek } = selected.value;
  week.value = await materializeWeek(isoYear, isoWeek);
  return week.value;
}

async function resolveSlot(slotIndex: number): Promise<string> {
  const w = await ensure();
  const id = w.slots[slotIndex]?.id;
  if (!id) throw new Error("This meal no longer exists");
  return id;
}

// ── Mobile day ───────────────────────────────────────────────────────────────
const mobileDay = ref(1);
let lastWeekForDay = -1;
// Opening a week shows today when it is in that week.
watch(week, (w) => {
  if (!w) return;
  const i = w.days.indexOf(today);
  if (i >= 0 && w.isoWeek !== lastWeekForDay) mobileDay.value = i + 1;
  lastWeekForDay = w.isoWeek;
});

// ── Entry panel ──────────────────────────────────────────────────────────────
const panelOpen = ref(false);
const panelDay = ref(1);
const panelSlot = ref(0);
const panelEntry = ref<PlanEntry | null>(null);

function openAdd(day: number, slotIndex: number) {
  panelEntry.value = null;
  panelDay.value = day;
  panelSlot.value = slotIndex;
  panelOpen.value = true;
}
function openEdit(entry: PlanEntry) {
  if (!week.value) return;
  panelEntry.value = entry;
  panelDay.value = entry.day;
  panelSlot.value = Math.max(
    0,
    week.value.slots.findIndex((s) => s.id === entry.weekSlotId),
  );
  panelOpen.value = true;
}

async function removeEntry(entry: PlanEntry) {
  try {
    await deleteEntry(entry.id);
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Could not remove",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

// ── Drag & drop (desktop) ────────────────────────────────────────────────────
async function moveEntry(entryId: string, slotIndex: number, day: number) {
  const w = week.value;
  const entry = w?.entries.find((e) => e.id === entryId);
  const slotId = w?.slots[slotIndex]?.id;
  if (!w || !entry || !slotId) return;
  if (entry.weekSlotId === slotId && entry.day === day) return;
  // Optimistic: show the chip in its new cell (totals follow from the reload).
  const snapshot = w.entries;
  const position = w.entries.filter(
    (e) => e.weekSlotId === slotId && e.day === day,
  ).length;
  w.entries = w.entries.map((e) =>
    e.id === entryId ? { ...e, weekSlotId: slotId, day, position } : e,
  );
  try {
    await updateEntry(entryId, { weekSlotId: slotId, day });
    await load();
  } catch (err: unknown) {
    w.entries = snapshot;
    toast.add({
      title: "Could not move the entry",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

// ── Clear ────────────────────────────────────────────────────────────────────
const clearing = ref<{ day?: number; count: number } | null>(null);
const clearOpen = computed({
  get: () => clearing.value !== null,
  set: (o) => {
    if (!o) clearing.value = null;
  },
});
const clearBusy = ref(false);

function askClear(day?: number) {
  const count =
    week.value?.entries.filter((e) => day === undefined || e.day === day)
      .length ?? 0;
  if (count > 0) clearing.value = { day, count };
}

async function confirmClear() {
  if (!clearing.value) return;
  clearBusy.value = true;
  try {
    const { isoYear, isoWeek } = selected.value;
    await clearEntries(isoYear, isoWeek, clearing.value.day);
    clearing.value = null;
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Could not clear",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    clearBusy.value = false;
  }
}

const itemsLabel = (n: number) => `${n} planned ${n === 1 ? "item" : "items"}`;

// ── Week meals ───────────────────────────────────────────────────────────────
const slotsOpen = ref(false);

// ── Add to shopping list ─────────────────────────────────────────────────────
const shoppingOpen = ref(false);
</script>

<template>
  <div>
    <!-- Toolbar -->
    <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div class="flex items-center gap-1">
        <UButton
          icon="i-lucide-chevron-left"
          color="neutral"
          variant="ghost"
          aria-label="Previous week"
          @click="goTo(shiftWeek(selected, -1))"
        />
        <div class="text-center min-w-44">
          <div class="font-semibold" data-week-label>
            Week {{ selected.isoWeek
            }}<span class="text-gray-500 font-normal"
              >, {{ selected.isoYear }}</span
            >
          </div>
          <div v-if="week" class="text-xs text-gray-500">
            {{ weekRange(week.days) }}
          </div>
        </div>
        <UButton
          icon="i-lucide-chevron-right"
          color="neutral"
          variant="ghost"
          aria-label="Next week"
          @click="goTo(shiftWeek(selected, 1))"
        />
        <UButton
          v-if="!isCurrent"
          size="sm"
          color="neutral"
          variant="outline"
          class="ml-1"
          @click="goTo(currentIsoWeek())"
        >
          This week
        </UButton>
      </div>
      <div v-if="week && week.slots.length > 0" class="flex items-center gap-1">
        <UButton
          icon="i-lucide-shopping-cart"
          color="neutral"
          variant="outline"
          size="sm"
          :disabled="week.entries.length === 0"
          data-add-to-shopping
          @click="shoppingOpen = true"
        >
          Add to shopping list
        </UButton>
        <UButton
          icon="i-lucide-list-ordered"
          color="neutral"
          variant="outline"
          size="sm"
          data-edit-week-slots
          @click="slotsOpen = true"
        >
          Meals this week
        </UButton>
        <UButton
          icon="i-lucide-eraser"
          color="neutral"
          variant="ghost"
          size="sm"
          :disabled="week.entries.length === 0"
          data-clear-week
          @click="askClear()"
        >
          Clear week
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
      title="Could not load the week"
      :description="loadError"
    />

    <template v-else-if="week">
      <MealsSetupPrompt v-if="week.slots.length === 0" />

      <template v-else>
        <!-- Week summary -->
        <div
          class="flex flex-wrap items-center gap-x-6 gap-y-2 mb-4 text-sm"
          data-week-summary
        >
          <span
            >Week: <MealsPlanBudgetBadge :cell="week.totals.week" size="md"
          /></span>
          <span class="text-gray-500"
            >Average per day:
            <strong class="text-gray-900 dark:text-gray-100 tabular-nums"
              >{{ formatKcal(week.totals.week.avgPerDay) }} kcal</strong
            >
            of {{ formatKcal(week.totals.days[0]!.target) }}</span
          >
          <span
            v-if="!week.materialized"
            class="text-xs text-gray-500"
            data-virtual-hint
          >
            Uses your meals from Settings until you plan something here.
          </span>
        </div>

        <MealsPlanWeekGrid
          class="hidden lg:block"
          :week="week"
          :today="today"
          @add="openAdd"
          @edit="openEdit"
          @remove="removeEntry"
          @move="moveEntry"
          @clear-day="askClear"
        />
        <MealsPlanDayList
          v-model:day="mobileDay"
          class="lg:hidden"
          :week="week"
          :today="today"
          @add="openAdd"
          @edit="openEdit"
          @remove="removeEntry"
          @clear-day="askClear"
        />

        <MealsPlanEntryPanel
          v-model:open="panelOpen"
          :week="week"
          :day="panelDay"
          :slot-index="panelSlot"
          :entry="panelEntry"
          :resolve-slot="resolveSlot"
          @saved="load"
        />
        <MealsPlanWeekSlotsDialog
          v-model:open="slotsOpen"
          :week="week"
          :ensure="ensure"
          @changed="load"
        />
        <MealsShoppingAddFromPlanDialog
          v-model:open="shoppingOpen"
          :week="week"
          :today="today"
        />
      </template>
    </template>

    <UModal
      v-model:open="clearOpen"
      :title="
        clearing?.day
          ? `Clear ${DAY_NAMES[clearing.day - 1]}?`
          : 'Clear the whole week?'
      "
    >
      <template #body>
        <p class="text-sm">
          This removes {{ itemsLabel(clearing?.count ?? 0) }}. The meals stay.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            variant="ghost"
            :disabled="clearBusy"
            @click="clearing = null"
          >
            Cancel
          </UButton>
          <UButton
            color="error"
            :loading="clearBusy"
            data-confirm-clear
            @click="confirmClear"
          >
            Clear
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
