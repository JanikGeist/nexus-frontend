<script setup lang="ts">
// Mobile week: one day at a time (day tabs), its meals stacked.
import type { PlanEntry, WeekPlan } from "~/composables/meals.types";
import { DAY_NAMES, DAY_SHORT, shortDate } from "~/utils/isoWeek";
import { formatKcal } from "~/utils/mealSlots";

const props = defineProps<{ week: WeekPlan; today: string }>();
const day = defineModel<number>("day", { required: true });
const emit = defineEmits<{
  add: [day: number, slotIndex: number];
  edit: [entry: PlanEntry];
  remove: [entry: PlanEntry];
  clearDay: [day: number];
}>();

const days = [1, 2, 3, 4, 5, 6, 7];
const slotOrder = computed(() =>
  props.week.slots.map((s) => s.id ?? s.name).join("|"),
);

function cellEntries(slotIndex: number): PlanEntry[] {
  const slot = props.week.slots[slotIndex];
  if (!slot?.id) return [];
  return props.week.entries
    .filter((e) => e.weekSlotId === slot.id && e.day === day.value)
    .sort((a, b) => a.position - b.position);
}

const dayCount = computed(
  () => props.week.entries.filter((e) => e.day === day.value).length,
);
</script>

<template>
  <div data-day-list>
    <div class="grid grid-cols-7 gap-1 mb-4" role="tablist">
      <button
        v-for="d in days"
        :key="d"
        type="button"
        role="tab"
        :aria-selected="d === day"
        class="flex flex-col items-center rounded-md py-1.5 text-xs border transition-colors"
        :class="
          d === day
            ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-950/50 dark:text-primary-300'
            : 'border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-400'
        "
        :data-day-tab="d"
        @click="day = d"
      >
        <span
          class="font-medium"
          :class="{ underline: week.days[d - 1] === today }"
          >{{ DAY_SHORT[d - 1] }}</span
        >
        <span>{{ week.days[d - 1]!.slice(8) }}</span>
        <span
          class="mt-0.5 h-1.5 w-1.5 rounded-full"
          :class="{
            'bg-green-500': week.totals.days[d - 1]!.status === 'OK',
            'bg-amber-500': week.totals.days[d - 1]!.status === 'WARN',
            'bg-red-500': week.totals.days[d - 1]!.status === 'OVER',
            'bg-gray-300 dark:bg-gray-700':
              week.totals.days[d - 1]!.status === 'EMPTY',
          }"
        />
      </button>
    </div>

    <div class="flex items-center justify-between mb-3">
      <h3 class="font-semibold">
        {{ DAY_NAMES[day - 1] }}, {{ shortDate(week.days[day - 1]!) }}
      </h3>
      <div class="flex items-center gap-1">
        <MealsPlanBudgetBadge :cell="week.totals.days[day - 1]!" size="md" />
        <UButton
          icon="i-lucide-eraser"
          size="sm"
          color="neutral"
          variant="ghost"
          :disabled="dayCount === 0"
          aria-label="Clear day"
          @click="emit('clearDay', day)"
        />
      </div>
    </div>

    <!-- Keyed by the meal order, like WeekGrid: a reorder renders anew. -->
    <div :key="slotOrder" class="space-y-3">
      <div
        v-for="(slot, si) in week.slots"
        :key="slot.id ?? `t${si}`"
        class="rounded-lg border border-gray-200 dark:border-gray-800 p-3"
        data-day-slot
      >
        <div class="flex items-center justify-between gap-2 mb-2">
          <div class="min-w-0">
            <span class="font-medium break-words">{{ slot.name }}</span>
            <span class="text-xs text-gray-500 ml-1"
              >{{ formatKcal(slot.kcalTarget) }} kcal</span
            >
          </div>
          <MealsPlanBudgetBadge :cell="week.totals.slots[si]![day - 1]!" />
        </div>
        <div class="space-y-1">
          <MealsPlanEntryChip
            v-for="entry in cellEntries(si)"
            :key="entry.id"
            :entry="entry"
            @edit="emit('edit', entry)"
            @remove="emit('remove', entry)"
          />
        </div>
        <UButton
          icon="i-lucide-plus"
          size="sm"
          color="neutral"
          variant="ghost"
          class="mt-1"
          data-add-entry
          @click="emit('add', day, si)"
        >
          Add
        </UButton>
      </div>
    </div>
  </div>
</template>
