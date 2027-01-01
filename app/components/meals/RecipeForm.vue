<script setup lang="ts">
// Shared by /meals/recipes/new and /meals/recipes/:id/edit. Validates on the
// client with the API's limits, maps server 400s onto fields, and guards
// against leaving with unsaved changes.
import {
  apiErrorMessage,
  apiErrorStatus,
  apiFieldErrors,
} from "~/utils/apiError";
import type { Recipe, SaveRecipeDto } from "~/composables/meals.types";

const props = defineProps<{ recipe?: Recipe | null }>();
const emit = defineEmits<{ saved: [recipe: Recipe] }>();

const { createRecipe, updateRecipe } = useMeals();
const toast = useToast();

const draft = ref<RecipeDraft>(
  props.recipe ? draftFromRecipe(props.recipe) : emptyDraft(),
);
const errors = ref<FieldErrors>({});
const formError = ref<string[]>([]);
const saving = ref(false);

// Unsaved-changes guard: compare against the last saved/loaded state.
const snapshot = ref(JSON.stringify(draft.value));
const dirty = computed(() => JSON.stringify(draft.value) !== snapshot.value);

onBeforeRouteLeave(() => {
  if (dirty.value && !window.confirm("Discard your unsaved changes?"))
    return false;
});
function onBeforeUnload(e: BeforeUnloadEvent) {
  if (dirty.value) e.preventDefault();
}
onMounted(() => window.addEventListener("beforeunload", onBeforeUnload));
onBeforeUnmount(() =>
  window.removeEventListener("beforeunload", onBeforeUnload),
);

// After the first submit attempt, errors follow the input live, so a fixed
// field loses its message right away.
const attempted = ref(false);
watch(
  draft,
  () => {
    if (attempted.value) errors.value = validateDraft(draft.value).errors;
  },
  { deep: true },
);

async function submit() {
  attempted.value = true;
  formError.value = [];
  const result = validateDraft(draft.value);
  errors.value = result.errors;
  if (!result.dto) {
    await nextTick();
    document
      .querySelector("[data-field-error]")
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
    return;
  }
  saving.value = true;
  try {
    const dto: SaveRecipeDto = result.dto;
    const saved = props.recipe
      ? await updateRecipe(props.recipe.id, dto)
      : await createRecipe(dto);
    snapshot.value = JSON.stringify(draft.value);
    emit("saved", saved);
  } catch (err: unknown) {
    const fieldErrors = apiErrorStatus(err) === 400 ? apiFieldErrors(err) : [];
    if (fieldErrors.length > 0) {
      const mapped = mapServerErrors(
        fieldErrors,
        result.lineRows,
        result.stepRows,
      );
      errors.value = mapped.errors;
      formError.value = mapped.unmatched;
    } else {
      toast.add({
        title: "Could not save the recipe",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  } finally {
    saving.value = false;
  }
}

const err = (key: string) => errors.value[key];
</script>

<template>
  <form class="max-w-4xl space-y-8" novalidate @submit.prevent="submit">
    <UAlert
      v-if="formError.length"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="The recipe could not be saved"
      :description="formError.join(' · ')"
    />

    <section class="space-y-4">
      <UFormField label="Cover photo">
        <MealsCoverImageInput v-model="draft.cover" />
      </UFormField>
      <UFormField
        label="Title"
        required
        :error="err('title')"
        :data-field-error="err('title') ? '' : undefined"
      >
        <UInput
          v-model="draft.title"
          :maxlength="200"
          class="w-full"
          autofocus
        />
      </UFormField>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <UFormField
          label="Portions"
          required
          :error="err('basePortions')"
          :data-field-error="err('basePortions') ? '' : undefined"
        >
          <UInput
            v-model.number="draft.basePortions"
            type="number"
            min="1"
            inputmode="numeric"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="kcal per portion"
          required
          :error="err('kcalPerPortion')"
          :data-field-error="err('kcalPerPortion') ? '' : undefined"
        >
          <UInput
            v-model.number="draft.kcalPerPortion"
            type="number"
            min="0"
            max="5000"
            inputmode="numeric"
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Time (minutes)"
          :error="err('timeMinutes')"
          :data-field-error="err('timeMinutes') ? '' : undefined"
        >
          <UInput
            v-model.number="draft.timeMinutes"
            type="number"
            min="0"
            inputmode="numeric"
            class="w-full"
          />
        </UFormField>
      </div>
      <UFormField label="Description" :error="err('descriptionMd')">
        <MealsMarkdownEditor v-model="draft.descriptionMd" />
      </UFormField>
    </section>

    <section>
      <h3 class="text-lg font-semibold mb-3">Ingredients</h3>
      <p v-if="err('lines')" class="text-sm text-error mb-2">
        {{ err("lines") }}
      </p>
      <MealsIngredientLinesEditor v-model="draft.lines" :errors="errors" />
    </section>

    <section>
      <h3 class="text-lg font-semibold mb-3">Steps</h3>
      <p v-if="err('steps')" class="text-sm text-error mb-2">
        {{ err("steps") }}
      </p>
      <MealsStepsEditor v-model="draft.steps" :errors="errors" />
    </section>

    <div
      class="flex gap-2 sticky bottom-0 py-3 bg-white/90 dark:bg-gray-900/90 backdrop-blur border-t border-gray-200 dark:border-gray-800"
    >
      <UButton type="submit" icon="i-lucide-check" :loading="saving">
        {{ recipe ? "Save changes" : "Create recipe" }}
      </UButton>
      <slot name="cancel" />
    </div>
  </form>
</template>
