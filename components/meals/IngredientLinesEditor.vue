<script setup lang="ts">
import type { PickedIngredient } from "~/composables/meals.types";
import type { FieldErrors, LineDraft } from "~/utils/recipeForm";

const lines = defineModel<LineDraft[]>({ required: true });
defineProps<{ errors: FieldErrors }>();

const { units, ensureUnits } = useMeals();
onMounted(() => ensureUnits().catch(() => {}));

const unitItems = computed(() => [
  { label: "—", value: NO_UNIT },
  ...units.value.map((u) => ({ label: unitLabel(u.code), value: u.code })),
]);

const rows = ref<HTMLElement[]>([]);

// Picking an ingredient pre-selects its default unit when no unit is set yet,
// then moves on to the amount (which also closes the picker's menu).
async function pick(index: number, ingredient: PickedIngredient | null) {
  const line = lines.value[index]!;
  line.ingredient = ingredient;
  if (!ingredient) return;
  if (ingredient.defaultUnit && line.unit === NO_UNIT)
    line.unit = ingredient.defaultUnit;
  await nextTick();
  rows.value[index]
    ?.querySelector<HTMLInputElement>('input[aria-label="Amount"]')
    ?.focus();
}

function move(index: number, by: -1 | 1) {
  const list = lines.value;
  const target = index + by;
  if (target < 0 || target >= list.length) return;
  [list[index], list[target]] = [list[target]!, list[index]!];
}

function remove(index: number) {
  lines.value.splice(index, 1);
}

function add() {
  lines.value.push(emptyLine());
}
</script>

<template>
  <div class="space-y-3">
    <div
      v-for="(line, i) in lines"
      :key="line.key"
      ref="rows"
      class="grid grid-cols-[1fr_auto] md:grid-cols-[minmax(0,2fr)_6.5rem_7rem_minmax(0,1.5fr)_auto] gap-2 items-start p-2 md:p-0 rounded-md border md:border-0 border-gray-200 dark:border-gray-800"
      data-line-row
    >
      <UFormField
        :error="errors[`lines.${i}.ingredient`]"
        class="col-span-2 md:col-span-1"
      >
        <MealsIngredientPicker
          :model-value="line.ingredient"
          @update:model-value="pick(i, $event)"
        />
      </UFormField>
      <div class="col-span-2 md:contents grid grid-cols-2 gap-2">
        <UFormField :error="errors[`lines.${i}.amount`]">
          <UInput
            v-model="line.amount"
            placeholder="Amount"
            inputmode="decimal"
            class="w-full"
            aria-label="Amount"
          />
        </UFormField>
        <UFormField :error="errors[`lines.${i}.unit`]">
          <USelect
            v-model="line.unit"
            :items="unitItems"
            class="w-full"
            aria-label="Unit"
          />
        </UFormField>
      </div>
      <UFormField :error="errors[`lines.${i}.note`]" class="col-span-1">
        <UInput
          v-model="line.note"
          placeholder="Note (optional)"
          :maxlength="200"
          class="w-full"
          aria-label="Note"
        />
      </UFormField>
      <div class="flex">
        <UButton
          icon="i-lucide-arrow-up"
          variant="ghost"
          size="sm"
          color="neutral"
          :disabled="i === 0"
          aria-label="Move up"
          @click="move(i, -1)"
        />
        <UButton
          icon="i-lucide-arrow-down"
          variant="ghost"
          size="sm"
          color="neutral"
          :disabled="i === lines.length - 1"
          aria-label="Move down"
          @click="move(i, 1)"
        />
        <UButton
          icon="i-lucide-x"
          variant="ghost"
          size="sm"
          color="neutral"
          aria-label="Remove line"
          @click="remove(i)"
        />
      </div>
    </div>
    <UButton
      icon="i-lucide-plus"
      variant="outline"
      size="sm"
      :disabled="lines.length >= 100"
      @click="add"
    >
      Add ingredient
    </UButton>
  </div>
</template>
