<script setup lang="ts">
// "kcal / target" in the color of its budget status.
import type { BudgetCell } from "~/composables/meals.types";
import { budgetClass, budgetLabel, formatKcal } from "~/utils/mealSlots";

defineProps<{ cell: BudgetCell; size?: "sm" | "md" }>();
</script>

<template>
  <span
    class="inline-flex items-center rounded tabular-nums whitespace-nowrap"
    :class="[
      budgetClass(cell.status),
      size === 'md'
        ? 'px-2 py-0.5 text-sm font-medium'
        : 'px-1.5 py-0.5 text-[11px]',
    ]"
    :title="budgetLabel[cell.status]"
    :data-status="cell.status"
  >
    {{ formatKcal(cell.kcal) }} / {{ formatKcal(cell.target) }}
  </span>
</template>
