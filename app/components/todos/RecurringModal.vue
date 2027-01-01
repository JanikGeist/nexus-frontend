<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Frequency, RecurringTodo } from "~/composables/useTodos";

const props = defineProps<{ open: boolean; recurring: RecurringTodo | null }>();
const emit = defineEmits<{
  "update:open": [value: boolean];
  saved: [recurring: RecurringTodo];
  manageLabels: [];
}>();

const { createRecurring, updateRecurring, labels, ensureLabels } = useTodos();
const toast = useToast();

const isEdit = computed(() => props.recurring !== null);

const title = ref("");
const description = ref("");
const priority = ref(2);
const frequency = ref<Frequency>("WEEKLY");
const interval = ref(1);
const byWeekday = ref<number[]>([]);
const dayOfMonth = ref(1);
const startDate = ref(todayStr());
const endDate = ref("");
const active = ref(true);
const selectedLabelIds = ref<string[]>([]);
const saving = ref(false);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    ensureLabels();
    const r = props.recurring;
    if (r) {
      title.value = r.title;
      description.value = r.description ?? "";
      priority.value = r.priority;
      frequency.value = r.frequency;
      interval.value = r.interval;
      byWeekday.value = [...r.byWeekday];
      dayOfMonth.value = r.dayOfMonth ?? 1;
      startDate.value = toDateStr(r.startDate);
      endDate.value = r.endDate ? toDateStr(r.endDate) : "";
      active.value = r.active;
      selectedLabelIds.value = r.labels.map((l) => l.id);
    } else {
      title.value = "";
      description.value = "";
      priority.value = 2;
      frequency.value = "WEEKLY";
      interval.value = 1;
      byWeekday.value = [];
      dayOfMonth.value = 1;
      startDate.value = todayStr();
      endDate.value = "";
      active.value = true;
      selectedLabelIds.value = [];
    }
  },
);

function toggleWeekday(v: number) {
  const i = byWeekday.value.indexOf(v);
  if (i === -1) byWeekday.value.push(v);
  else byWeekday.value.splice(i, 1);
}
function toggleLabel(id: string) {
  const i = selectedLabelIds.value.indexOf(id);
  if (i === -1) selectedLabelIds.value.push(id);
  else selectedLabelIds.value.splice(i, 1);
}

function validate(): string | null {
  if (!title.value.trim()) return "Title is required";
  if (!startDate.value) return "Start date is required";
  if (frequency.value === "WEEKLY" && byWeekday.value.length === 0)
    return "Pick at least one weekday";
  if (
    frequency.value === "MONTHLY" &&
    (dayOfMonth.value < 1 || dayOfMonth.value > 31)
  )
    return "Day of month must be 1–31";
  if (endDate.value && endDate.value < startDate.value)
    return "End date cannot be before start date";
  return null;
}

async function save() {
  const problem = validate();
  if (problem) {
    toast.add({ title: problem, color: "error" });
    return;
  }
  saving.value = true;
  try {
    const common = {
      title: title.value.trim(),
      description: description.value.trim() || null,
      priority: priority.value,
      frequency: frequency.value,
      interval: interval.value,
      startDate: startDate.value,
      endDate: endDate.value || null,
      labelIds: [...selectedLabelIds.value],
      ...(frequency.value === "WEEKLY"
        ? { byWeekday: [...byWeekday.value] }
        : {}),
      ...(frequency.value === "MONTHLY"
        ? { dayOfMonth: dayOfMonth.value }
        : {}),
    };
    const result = props.recurring
      ? await updateRecurring(props.recurring.id, {
          ...common,
          active: active.value,
        })
      : await createRecurring({
          ...common,
          description: common.description ?? undefined,
        });
    emit("saved", result);
    emit("update:open", false);
    toast.add({
      title: isEdit.value ? "Template updated" : "Template created",
      color: "success",
    });
  } catch (err: unknown) {
    toast.add({
      title: "Could not save template",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <UModal
    :open="open"
    :title="isEdit ? 'Edit recurring todo' : 'New recurring todo'"
    :ui="{ content: 'sm:max-w-lg' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="space-y-4">
        <UFormField label="Title" required>
          <UInput
            v-model="title"
            placeholder="e.g. Water the plants"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Description">
          <UTextarea v-model="description" :rows="2" class="w-full" />
        </UFormField>

        <div class="grid grid-cols-2 gap-3">
          <UFormField label="Frequency">
            <USelect
              v-model="frequency"
              :items="FREQUENCY_OPTIONS"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Priority">
            <USelect
              v-model="priority"
              :items="PRIORITY_OPTIONS"
              class="w-full"
            />
          </UFormField>
        </div>

        <UFormField
          :label="`Repeat every (${frequency === 'DAILY' ? 'days' : frequency === 'WEEKLY' ? 'weeks' : 'months'})`"
        >
          <UInput
            v-model.number="interval"
            type="number"
            :min="1"
            :max="365"
            class="w-full"
          />
        </UFormField>

        <UFormField v-if="frequency === 'WEEKLY'" label="On weekdays">
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="w in WEEKDAY_OPTIONS"
              :key="w.value"
              type="button"
              class="w-10 py-1.5 rounded-lg text-xs font-medium border transition-colors"
              :class="
                byWeekday.includes(w.value)
                  ? 'bg-primary-500 border-primary-500 text-white'
                  : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-primary-400'
              "
              @click="toggleWeekday(w.value)"
            >
              {{ w.label }}
            </button>
          </div>
        </UFormField>

        <UFormField v-if="frequency === 'MONTHLY'" label="Day of month">
          <UInput
            v-model.number="dayOfMonth"
            type="number"
            :min="1"
            :max="31"
            class="w-full"
          />
        </UFormField>

        <div class="grid grid-cols-2 gap-3">
          <UFormField label="Start date" required>
            <UInput v-model="startDate" type="date" class="w-full" />
          </UFormField>
          <UFormField label="End date (optional)">
            <UInput v-model="endDate" type="date" class="w-full" />
          </UFormField>
        </div>

        <UFormField label="Labels">
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              v-for="l in labels"
              :key="l.id"
              type="button"
              class="transition-transform hover:scale-105"
              :class="
                selectedLabelIds.includes(l.id) ? '' : 'opacity-40 grayscale'
              "
              @click="toggleLabel(l.id)"
            >
              <TodosLabelChip :label="l" />
            </button>
            <UButton
              variant="ghost"
              size="xs"
              icon="i-lucide-settings-2"
              @click="emit('manageLabels')"
            >
              {{ labels.length ? "Manage" : "Add labels" }}
            </UButton>
          </div>
        </UFormField>

        <UFormField v-if="isEdit" label="Active">
          <USwitch v-model="active" />
        </UFormField>
      </div>

      <div class="flex items-center justify-end gap-2 mt-6">
        <UButton
          variant="ghost"
          :disabled="saving"
          @click="emit('update:open', false)"
          >Cancel</UButton
        >
        <UButton icon="i-lucide-check" :loading="saving" @click="save">
          {{ isEdit ? "Save" : "Create" }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
