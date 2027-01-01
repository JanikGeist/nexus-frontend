<script setup lang="ts">
// Meals → Settings: the user's meals (slot templates) with their kcal targets.
// A week copies these on its first edit; already planned weeks keep their own
// copy, so changes here only reach weeks that haven't been edited yet.
import { apiErrorMessage } from "~/utils/apiError";
import {
  MAX_MEAL_SLOTS,
  SLOT_KCAL_MAX,
  SLOT_NAME_MAX_LENGTH,
  type MealSlot,
} from "~/composables/meals.types";
import {
  formatKcal,
  parseSlot,
  slotSaveError,
  type SlotErrors,
} from "~/utils/mealSlots";

const { listSlots, createSlot, updateSlot, deleteSlot, reorderSlots } =
  useMeals();
const toast = useToast();

interface Row {
  slot: MealSlot;
  name: string;
  kcalTarget: string;
  errors: SlotErrors;
  saving: boolean;
}

const rows = ref<Row[]>([]);
const loading = ref(true);

const toRow = (slot: MealSlot): Row => ({
  slot,
  name: slot.name,
  kcalTarget: String(slot.kcalTarget),
  errors: {},
  saving: false,
});

async function load() {
  try {
    rows.value = (await listSlots()).slots.map(toRow);
  } catch (err: unknown) {
    toast.add({
      title: "Could not load your meals",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const atLimit = computed(() => rows.value.length >= MAX_MEAL_SLOTS);

/** Follows the fields while typing; an invalid target counts as its saved value. */
const dayTotal = computed(() =>
  rows.value.reduce((sum, r) => {
    const typed = String(r.kcalTarget).trim();
    return (
      sum +
      (/^\d+$/.test(typed) && Number(typed) <= SLOT_KCAL_MAX
        ? Number(typed)
        : r.slot.kcalTarget)
    );
  }, 0),
);

// ── Inline edit: saved when a field is left or Enter is pressed ─────────────
async function save(row: Row) {
  if (row.saving) return;
  const { value, errors } = parseSlot(row);
  row.errors = errors;
  if (!value) return;
  const changes = {
    ...(value.name !== row.slot.name ? { name: value.name } : {}),
    ...(value.kcalTarget !== row.slot.kcalTarget
      ? { kcalTarget: value.kcalTarget }
      : {}),
  };
  if (Object.keys(changes).length === 0) {
    row.name = row.slot.name;
    return;
  }
  row.saving = true;
  try {
    row.slot = await updateSlot(row.slot.id, changes);
    row.name = row.slot.name;
    row.kcalTarget = String(row.slot.kcalTarget);
  } catch (err: unknown) {
    row.errors = slotSaveError(err, apiErrorMessage(err));
  } finally {
    row.saving = false;
  }
}

function revert(row: Row) {
  row.name = row.slot.name;
  row.kcalTarget = String(row.slot.kcalTarget);
  row.errors = {};
}

// ── Reorder ──────────────────────────────────────────────────────────────────
const reordering = ref(false);

async function move(index: number, by: -1 | 1) {
  const target = index + by;
  if (target < 0 || target >= rows.value.length) return;
  const next = [...rows.value];
  [next[index], next[target]] = [next[target]!, next[index]!];
  rows.value = next;
  reordering.value = true;
  try {
    await reorderSlots(next.map((r) => r.slot.id));
  } catch (err: unknown) {
    toast.add({
      title: "Could not reorder your meals",
      description: apiErrorMessage(err),
      color: "error",
    });
    await load();
  } finally {
    reordering.value = false;
  }
}

// ── Add ──────────────────────────────────────────────────────────────────────
const newName = ref("");
const newKcal = ref("");
const newErrors = ref<SlotErrors>({});
const adding = ref(false);

async function add() {
  if (atLimit.value) return;
  const { value, errors } = parseSlot({
    name: newName.value,
    kcalTarget: newKcal.value,
  });
  newErrors.value = errors;
  if (!value) return;
  adding.value = true;
  try {
    rows.value.push(toRow(await createSlot(value)));
    newName.value = "";
    newKcal.value = "";
  } catch (err: unknown) {
    newErrors.value = slotSaveError(err, apiErrorMessage(err));
  } finally {
    adding.value = false;
  }
}

// ── Delete ───────────────────────────────────────────────────────────────────
const deleting = ref<Row | null>(null);
const busy = ref(false);
const deleteOpen = computed({
  get: () => deleting.value !== null,
  set: (open) => {
    if (!open) deleting.value = null;
  },
});

async function confirmDelete() {
  const row = deleting.value;
  if (!row) return;
  busy.value = true;
  try {
    await deleteSlot(row.slot.id);
    rows.value = rows.value.filter((r) => r !== row);
    deleting.value = null;
  } catch (err: unknown) {
    toast.add({
      title: "Could not delete the meal",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="max-w-3xl">
    <h2 class="text-lg font-semibold mb-1">Meals of your day</h2>
    <p class="text-sm text-gray-500 mb-4">
      Each meal gets a kcal target; together they make your daily budget. Up to
      {{ MAX_MEAL_SLOTS }} meals.
    </p>

    <UAlert
      icon="i-lucide-info"
      color="neutral"
      variant="subtle"
      class="mb-6"
      description="Changes apply to weeks you haven't edited yet. Edit an already planned week on its plan page."
    />

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>

    <template v-else>
      <p v-if="rows.length === 0" class="text-sm text-gray-500 mb-4" data-empty>
        No meals yet. Add your first one below, for example “Breakfast” with 500
        kcal.
      </p>

      <ul
        v-else
        class="divide-y divide-gray-100 dark:divide-gray-800 border-y border-gray-100 dark:border-gray-800"
        data-slot-list
      >
        <li
          v-for="(row, i) in rows"
          :key="row.slot.id"
          class="py-3 flex items-start gap-2"
          data-slot-row
        >
          <div class="flex flex-col -my-1">
            <UButton
              icon="i-lucide-chevron-up"
              variant="ghost"
              color="neutral"
              size="xs"
              :disabled="i === 0 || reordering"
              :aria-label="`Move ${row.slot.name} up`"
              @click="move(i, -1)"
            />
            <UButton
              icon="i-lucide-chevron-down"
              variant="ghost"
              color="neutral"
              size="xs"
              :disabled="i === rows.length - 1 || reordering"
              :aria-label="`Move ${row.slot.name} down`"
              @click="move(i, 1)"
            />
          </div>
          <UFormField :error="row.errors.name" class="flex-1 min-w-0">
            <UInput
              v-model="row.name"
              :maxlength="SLOT_NAME_MAX_LENGTH"
              class="w-full"
              aria-label="Meal name"
              @blur="save(row)"
              @keydown.enter="save(row)"
              @keydown.esc="revert(row)"
            />
          </UFormField>
          <UFormField
            :error="row.errors.kcalTarget"
            class="w-28 sm:w-36 shrink-0"
          >
            <UInput
              v-model="row.kcalTarget"
              inputmode="numeric"
              class="w-full"
              aria-label="kcal target"
              :ui="{ trailing: 'pointer-events-none' }"
              @blur="save(row)"
              @keydown.enter="save(row)"
              @keydown.esc="revert(row)"
            >
              <template #trailing>
                <span class="text-xs text-gray-500">kcal</span>
              </template>
            </UInput>
          </UFormField>
          <div class="flex items-center h-8">
            <UIcon
              v-if="row.saving"
              name="i-lucide-loader-circle"
              class="animate-spin text-gray-400 mr-1"
            />
            <UButton
              icon="i-lucide-trash-2"
              variant="ghost"
              color="error"
              size="sm"
              :aria-label="`Delete ${row.slot.name}`"
              @click="deleting = row"
            />
          </div>
        </li>
      </ul>

      <div
        v-if="rows.length > 0"
        class="flex justify-between items-baseline py-3 px-1 font-medium"
        data-day-total
      >
        <span>Day total</span>
        <span class="tabular-nums">{{ formatKcal(dayTotal) }} kcal</span>
      </div>

      <form
        class="mt-4 flex flex-wrap sm:flex-nowrap items-start gap-2"
        data-add-slot
        @submit.prevent="add"
      >
        <UFormField :error="newErrors.name" class="flex-1 min-w-0">
          <UInput
            v-model="newName"
            :maxlength="SLOT_NAME_MAX_LENGTH"
            placeholder="New meal"
            class="w-full"
            aria-label="New meal name"
            :disabled="atLimit"
          />
        </UFormField>
        <UFormField :error="newErrors.kcalTarget" class="w-28 sm:w-36 shrink-0">
          <UInput
            v-model="newKcal"
            inputmode="numeric"
            placeholder="0"
            class="w-full"
            aria-label="New meal kcal target"
            :disabled="atLimit"
            :ui="{ trailing: 'pointer-events-none' }"
          >
            <template #trailing>
              <span class="text-xs text-gray-500">kcal</span>
            </template>
          </UInput>
        </UFormField>
        <UButton
          type="submit"
          icon="i-lucide-plus"
          :loading="adding"
          :disabled="atLimit"
        >
          Add meal
        </UButton>
      </form>
      <p v-if="atLimit" class="text-sm text-gray-500 mt-2">
        You have {{ MAX_MEAL_SLOTS }} meals, the maximum. Delete one to add
        another.
      </p>
    </template>

    <UModal
      v-model:open="deleteOpen"
      :title="deleting ? `Delete “${deleting.slot.name}”?` : ''"
    >
      <template #body>
        <p class="text-sm">
          Weeks you have already planned keep this meal and what’s planned in
          it. New weeks won’t have it.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton variant="ghost" :disabled="busy" @click="deleting = null">
            Cancel
          </UButton>
          <UButton color="error" :loading="busy" @click="confirmDelete">
            Delete
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
