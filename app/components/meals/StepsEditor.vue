<script setup lang="ts">
import type { FieldErrors, StepDraft } from "~/utils/recipeForm";

const steps = defineModel<StepDraft[]>({ required: true });
defineProps<{ errors: FieldErrors }>();

function add() {
  steps.value.push({ key: newKey(), text: "" });
}

function remove(index: number) {
  steps.value.splice(index, 1);
}

function move(index: number, by: -1 | 1) {
  const list = steps.value;
  const target = index + by;
  if (target < 0 || target >= list.length) return;
  [list[index], list[target]] = [list[target]!, list[index]!];
}
</script>

<template>
  <div class="space-y-3">
    <div
      v-for="(step, i) in steps"
      :key="step.key"
      class="flex gap-2 items-start"
      data-step-row
    >
      <span
        class="flex items-center justify-center w-7 h-7 mt-1 shrink-0 rounded-full bg-primary-50 dark:bg-primary-950 text-primary-600 dark:text-primary-400 text-sm font-semibold"
      >
        {{ i + 1 }}
      </span>
      <UFormField :error="errors[`steps.${i}`]" class="flex-1">
        <UTextarea
          v-model="step.text"
          :rows="2"
          autoresize
          :maxlength="4000"
          class="w-full"
          :aria-label="`Step ${i + 1}`"
        />
      </UFormField>
      <div class="flex flex-col sm:flex-row">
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
          :disabled="i === steps.length - 1"
          aria-label="Move down"
          @click="move(i, 1)"
        />
        <UButton
          icon="i-lucide-x"
          variant="ghost"
          size="sm"
          color="neutral"
          aria-label="Remove step"
          @click="remove(i)"
        />
      </div>
    </div>
    <UButton
      icon="i-lucide-plus"
      variant="outline"
      size="sm"
      :disabled="steps.length >= 50"
      @click="add"
    >
      Add step
    </UButton>
  </div>
</template>
