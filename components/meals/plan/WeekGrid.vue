<script setup lang="ts">
// Desktop week: 7 day columns × one row per meal, a totals row, and drag &
// drop of entries between cells.
import type { PlanEntry, WeekPlan } from "~/composables/meals.types";
import { DAY_SHORT, shortDate } from "~/utils/isoWeek";
import { formatKcal } from "~/utils/mealSlots";

const props = defineProps<{ week: WeekPlan; today: string }>();
const emit = defineEmits<{
  add: [day: number, slotIndex: number];
  edit: [entry: PlanEntry];
  remove: [entry: PlanEntry];
  move: [entryId: string, slotIndex: number, day: number];
  clearDay: [day: number];
}>();

const days = [1, 2, 3, 4, 5, 6, 7];
const slotOrder = computed(() =>
  props.week.slots.map((s) => s.id ?? s.name).join("|"),
);

function cellEntries(slotIndex: number, day: number): PlanEntry[] {
  const slot = props.week.slots[slotIndex];
  if (!slot?.id) return [];
  return props.week.entries
    .filter((e) => e.weekSlotId === slot.id && e.day === day)
    .sort((a, b) => a.position - b.position);
}

const dayCount = (day: number) =>
  props.week.entries.filter((e) => e.day === day).length;

const dragOver = ref<string | null>(null);
const cellKey = (slotIndex: number, day: number) => `${slotIndex}:${day}`;

function onDrop(e: DragEvent, slotIndex: number, day: number) {
  dragOver.value = null;
  const id = e.dataTransfer?.getData("text/x-plan-entry");
  if (id) emit("move", id, slotIndex, day);
}

const dayMenu = (day: number) => [
  [
    {
      label: "Clear day",
      icon: "i-lucide-eraser",
      color: "error" as const,
      disabled: dayCount(day) === 0,
      onSelect: () => emit("clearDay", day),
    },
  ],
];
</script>

<template>
  <div class="overflow-x-auto" data-week-grid>
    <!-- Keyed by the meal order: a reorder renders the grid anew instead of
         moving rows (moving them re-mounted cached button vnodes, which Vue then
         tried to hydrate and the page broke). -->
    <div
      :key="slotOrder"
      class="grid min-w-[60rem] grid-cols-[8.5rem_repeat(7,minmax(0,1fr))] border-t border-l border-gray-200 dark:border-gray-800 text-sm"
    >
      <!-- Header -->
      <div
        class="border-r border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/60"
      />
      <div
        v-for="day in days"
        :key="`h${day}`"
        class="flex items-center justify-between gap-1 border-r border-b border-gray-200 dark:border-gray-800 px-2 py-1.5"
        :class="
          week.days[day - 1] === today
            ? 'bg-primary-50 dark:bg-primary-950/40'
            : 'bg-gray-50 dark:bg-gray-900/60'
        "
        :data-day-header="day"
      >
        <div class="min-w-0">
          <div
            class="font-medium"
            :class="{
              'text-primary-600 dark:text-primary-400':
                week.days[day - 1] === today,
            }"
          >
            {{ DAY_SHORT[day - 1] }}
          </div>
          <div class="text-xs text-gray-500">
            {{ shortDate(week.days[day - 1]!) }}
          </div>
        </div>
        <UDropdownMenu :items="dayMenu(day)" :content="{ align: 'end' }">
          <UButton
            icon="i-lucide-ellipsis-vertical"
            size="xs"
            color="neutral"
            variant="ghost"
            :aria-label="`Actions for ${DAY_SHORT[day - 1]}`"
          />
        </UDropdownMenu>
      </div>

      <!-- Meals -->
      <template v-for="(slot, si) in week.slots" :key="slot.id ?? `t${si}`">
        <div
          class="border-r border-b border-gray-200 dark:border-gray-800 px-2 py-2 bg-gray-50 dark:bg-gray-900/60"
          data-slot-label
        >
          <div class="font-medium break-words">
            {{ slot.name }}
          </div>
          <div class="text-xs text-gray-500 tabular-nums">
            {{ formatKcal(slot.kcalTarget) }} kcal
          </div>
        </div>
        <div
          v-for="day in days"
          :key="`c${si}-${day}`"
          class="flex flex-col gap-1 border-r border-b border-gray-200 dark:border-gray-800 p-1.5 min-h-24 transition-colors"
          :class="
            dragOver === cellKey(si, day)
              ? 'bg-primary-50 dark:bg-primary-950/40'
              : ''
          "
          :data-cell="cellKey(si, day)"
          @dragover.prevent="dragOver = cellKey(si, day)"
          @dragleave="
            dragOver = dragOver === cellKey(si, day) ? null : dragOver
          "
          @drop.prevent="onDrop($event, si, day)"
        >
          <MealsPlanEntryChip
            v-for="entry in cellEntries(si, day)"
            :key="entry.id"
            :entry="entry"
            draggable
            @edit="emit('edit', entry)"
            @remove="emit('remove', entry)"
          />
          <div class="mt-auto flex items-center justify-between gap-1 pt-1">
            <MealsPlanBudgetBadge :cell="week.totals.slots[si]![day - 1]!" />
            <UButton
              icon="i-lucide-plus"
              size="xs"
              color="neutral"
              variant="ghost"
              :aria-label="`Add to ${slot.name} on ${DAY_SHORT[day - 1]}`"
              data-add-entry
              @click="emit('add', day, si)"
            />
          </div>
        </div>
      </template>

      <!-- Totals -->
      <div
        class="border-r border-b border-gray-200 dark:border-gray-800 px-2 py-2 font-medium bg-gray-50 dark:bg-gray-900/60"
      >
        Day total
      </div>
      <div
        v-for="day in days"
        :key="`t${day}`"
        class="border-r border-b border-gray-200 dark:border-gray-800 p-1.5"
        :data-day-total="day"
      >
        <MealsPlanBudgetBadge :cell="week.totals.days[day - 1]!" size="md" />
      </div>
    </div>
  </div>
</template>
