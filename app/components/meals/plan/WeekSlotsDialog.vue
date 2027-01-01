<script setup lang="ts">
// "Edit meals for this week": the week's own copy of the meals. Changes here
// never touch the templates in Settings. An unedited week is materialized on
// the first change (`ensure`), then edited by slot id.
import { apiErrorBody, apiErrorMessage, isProblem } from "~/utils/apiError";
import type { WeekPlan } from "~/composables/meals.types";
import {
  MAX_MEAL_SLOTS,
  SLOT_NAME_MAX_LENGTH,
} from "~/composables/meals.types";
import {
  formatKcal,
  parseSlot,
  slotSaveError,
  type SlotErrors,
} from "~/utils/mealSlots";

const props = defineProps<{
  week: WeekPlan;
  ensure: () => Promise<WeekPlan>;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ changed: [] }>();

const { addWeekSlot, updateWeekSlot, deleteWeekSlot, reorderWeekSlots } =
  useMeals();
const toast = useToast();

interface Row {
  key: string;
  position: number;
  name: string;
  kcalTarget: string;
  errors: SlotErrors;
  saving: boolean;
}
const rows = ref<Row[]>([]);

function reset() {
  rows.value = props.week.slots.map((s) => ({
    // Keyed by slot, so a reorder moves the inputs with their meal.
    key: s.id ?? `template-${s.name}`,
    position: s.position,
    name: s.name,
    kcalTarget: String(s.kcalTarget),
    errors: {},
    saving: false,
  }));
}
watch(open, (o) => {
  if (o) reset();
});
watch(
  () => props.week,
  () => {
    if (open.value) reset();
  },
);

const dayTotal = computed(() =>
  props.week.slots.reduce((s, x) => s + x.kcalTarget, 0),
);
const atLimit = computed(() => props.week.slots.length >= MAX_MEAL_SLOTS);

async function slotId(position: number): Promise<string> {
  const week = await props.ensure();
  const id = week.slots.find((s) => s.position === position)?.id;
  if (!id) throw new Error("This meal no longer exists");
  return id;
}

async function save(row: Row) {
  if (row.saving) return;
  const saved = props.week.slots.find((s) => s.position === row.position);
  if (!saved) return;
  const { value, errors } = parseSlot(row);
  row.errors = errors;
  if (!value) return;
  const changes = {
    ...(value.name !== saved.name ? { name: value.name } : {}),
    ...(value.kcalTarget !== saved.kcalTarget
      ? { kcalTarget: value.kcalTarget }
      : {}),
  };
  if (Object.keys(changes).length === 0) return;
  row.saving = true;
  try {
    await updateWeekSlot(await slotId(row.position), changes);
    emit("changed");
  } catch (err: unknown) {
    row.errors = slotSaveError(err, apiErrorMessage(err));
  } finally {
    row.saving = false;
  }
}

const busy = ref(false);

async function move(index: number, by: -1 | 1) {
  const target = index + by;
  if (target < 0 || target >= props.week.slots.length) return;
  busy.value = true;
  try {
    const week = await props.ensure();
    const ids = week.slots.map((s) => s.id!);
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    await reorderWeekSlots(week.isoYear, week.isoWeek, ids);
    emit("changed");
  } catch (err: unknown) {
    toast.add({
      title: "Could not reorder",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

// ── Remove (asks again when the meal has entries) ───────────────────────────
const removing = ref<{
  position: number;
  name: string;
  entries: number;
} | null>(null);
const confirmOpen = computed({
  get: () => removing.value !== null,
  set: (o) => {
    if (!o) removing.value = null;
  },
});

async function remove(position: number, force = false) {
  busy.value = true;
  try {
    const id = await slotId(position);
    try {
      await deleteWeekSlot(id, force);
    } catch (err: unknown) {
      if (isProblem(err, "slot-has-entries", "SLOT_HAS_ENTRIES")) {
        const name =
          props.week.slots.find((s) => s.position === position)?.name ?? "";
        const entries = apiErrorBody(err)?.entries;
        removing.value = {
          position,
          name,
          entries: typeof entries === "number" ? entries : 0,
        };
        return;
      }
      throw err;
    }
    removing.value = null;
    emit("changed");
  } catch (err: unknown) {
    toast.add({
      title: "Could not remove the meal",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

// ── Add ──────────────────────────────────────────────────────────────────────
const newName = ref("");
const newKcal = ref("");
const newErrors = ref<SlotErrors>({});

async function add() {
  const { value, errors } = parseSlot({
    name: newName.value,
    kcalTarget: newKcal.value,
  });
  newErrors.value = errors;
  if (!value) return;
  busy.value = true;
  try {
    const week = await props.ensure();
    await addWeekSlot(week.isoYear, week.isoWeek, value);
    newName.value = "";
    newKcal.value = "";
    emit("changed");
  } catch (err: unknown) {
    newErrors.value = slotSaveError(err, apiErrorMessage(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Meals for this week"
    description="Only this week changes. Your meals in Settings stay as they are."
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <ul class="divide-y divide-gray-100 dark:divide-gray-800" data-week-slots>
        <li
          v-for="(row, i) in rows"
          :key="row.key"
          class="py-2 flex items-start gap-2"
          data-week-slot-row
        >
          <div class="flex flex-col -my-1">
            <UButton
              icon="i-lucide-chevron-up"
              variant="ghost"
              color="neutral"
              size="xs"
              :disabled="i === 0 || busy"
              :aria-label="`Move ${row.name} up`"
              @click="move(i, -1)"
            />
            <UButton
              icon="i-lucide-chevron-down"
              variant="ghost"
              color="neutral"
              size="xs"
              :disabled="i === rows.length - 1 || busy"
              :aria-label="`Move ${row.name} down`"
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
            />
          </UFormField>
          <UFormField :error="row.errors.kcalTarget" class="w-28 shrink-0">
            <UInput
              v-model="row.kcalTarget"
              inputmode="numeric"
              class="w-full"
              aria-label="kcal target"
              :ui="{ trailing: 'pointer-events-none' }"
              @blur="save(row)"
              @keydown.enter="save(row)"
            >
              <template #trailing>
                <span class="text-xs text-gray-500">kcal</span>
              </template>
            </UInput>
          </UFormField>
          <UButton
            icon="i-lucide-trash-2"
            variant="ghost"
            color="error"
            size="sm"
            :disabled="busy"
            :aria-label="`Remove ${row.name}`"
            @click="remove(row.position)"
          />
        </li>
      </ul>
      <div class="flex justify-between py-2 px-1 text-sm font-medium">
        <span>Day total</span>
        <span class="tabular-nums">{{ formatKcal(dayTotal) }} kcal</span>
      </div>
      <form class="flex items-start gap-2 mt-2" @submit.prevent="add">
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
        <UFormField :error="newErrors.kcalTarget" class="w-28 shrink-0">
          <UInput
            v-model="newKcal"
            inputmode="numeric"
            placeholder="0"
            class="w-full"
            aria-label="New meal kcal target"
            :disabled="atLimit"
          />
        </UFormField>
        <UButton
          type="submit"
          icon="i-lucide-plus"
          :disabled="atLimit"
          :loading="busy"
        >
          Add
        </UButton>
      </form>
    </template>
  </UModal>

  <UModal
    v-model:open="confirmOpen"
    :title="removing ? `Remove “${removing.name}” from this week?` : ''"
  >
    <template #body>
      <p class="text-sm">
        It has {{ removing?.entries }} planned
        {{ removing?.entries === 1 ? "item" : "items" }} this week; they are
        removed too.
      </p>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton variant="ghost" :disabled="busy" @click="removing = null">
          Cancel
        </UButton>
        <UButton
          color="error"
          :loading="busy"
          @click="removing && remove(removing.position, true)"
        >
          Remove
        </UButton>
      </div>
    </template>
  </UModal>
</template>
