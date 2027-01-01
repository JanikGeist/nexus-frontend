<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { CountryOption, TripDetail } from "~/composables/useVacations";
import { useVacations } from "~/composables/useVacations";

const props = defineProps<{
  open: boolean;
  trip: TripDetail;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  saved: [];
}>();

const { updateSettings, fetchCountries } = useVacations();
const toast = useToast();

const limitEnabled = ref(false);
const limit = ref("3");
const anonymousVoting = ref(false);
const originEnabled = ref(false);
const originCode = ref<string | null>(null);
const saving = ref(false);

const countries = ref<CountryOption[]>([]);
const countriesLoading = ref(false);
const countryItems = computed(() =>
  countries.value.map((c) => ({ label: c.name, value: c.code })),
);

watch(
  () => props.open,
  async (open) => {
    if (!open) return;
    limitEnabled.value = props.trip.maxProposalsPerUser !== null;
    limit.value = String(props.trip.maxProposalsPerUser ?? 3);
    anonymousVoting.value = props.trip.anonymousVoting;
    originEnabled.value = props.trip.originCountry !== null;
    originCode.value = props.trip.originCountry?.code ?? null;

    if (countries.value.length === 0) {
      countriesLoading.value = true;
      try {
        countries.value = await fetchCountries();
      } catch (err: unknown) {
        toast.add({
          title: "Could not load countries",
          description: apiErrorMessage(err),
          color: "error",
        });
      } finally {
        countriesLoading.value = false;
      }
    }
  },
  { immediate: true },
);

const parsedLimit = computed(() => {
  const n = Number.parseInt(limit.value, 10);
  return Number.isFinite(n) && n >= 1 ? n : null;
});

const valid = computed(
  () =>
    (!limitEnabled.value || parsedLimit.value !== null) &&
    (!originEnabled.value || originCode.value !== null),
);

async function save() {
  if (!valid.value) return;
  saving.value = true;
  try {
    await updateSettings(props.trip.id, {
      maxProposalsPerUser: limitEnabled.value ? parsedLimit.value : null,
      anonymousVoting: anonymousVoting.value,
      originCountry: originEnabled.value ? originCode.value : null,
    });
    toast.add({ title: "Settings saved", color: "success" });
    emit("saved");
    emit("update:open", false);
  } catch (err: unknown) {
    toast.add({
      title: "Could not save settings",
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
    title="Trip settings"
    description="Only you, as the trip owner, can change these."
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="space-y-5">
        <div>
          <div class="flex items-center justify-between gap-4">
            <div>
              <p class="text-sm font-medium">Limit proposals per person</p>
              <p class="text-xs text-gray-500">
                Caps how many locations each member can suggest.
              </p>
            </div>
            <USwitch v-model="limitEnabled" />
          </div>
          <UInput
            v-if="limitEnabled"
            v-model="limit"
            type="number"
            min="1"
            class="mt-3 w-28"
            :ui="{ base: 'tabular-nums' }"
          />
        </div>

        <div class="flex items-center justify-between gap-4">
          <div>
            <p class="text-sm font-medium">Anonymous voting</p>
            <p class="text-xs text-gray-500">
              Hides who voted for what. Vote totals stay visible, and everyone
              still sees who proposed each location.
            </p>
          </div>
          <USwitch v-model="anonymousVoting" />
        </div>

        <div>
          <div class="flex items-center justify-between gap-4">
            <div>
              <p class="text-sm font-medium">Departing from</p>
              <p class="text-xs text-gray-500">
                Drives each proposal's distance and its "Check flights" link.
                Members can view departures from their own country too, without
                changing this.
              </p>
            </div>
            <USwitch v-model="originEnabled" />
          </div>
          <USelectMenu
            v-if="originEnabled"
            :model-value="originCode ?? undefined"
            :items="countryItems"
            value-key="value"
            :loading="countriesLoading"
            :search-input="{ placeholder: 'Search countries…' }"
            placeholder="Choose a country"
            class="mt-3 w-56"
            @update:model-value="
              (v: string | undefined) => {
                originCode = v ?? null;
              }
            "
          />
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton
          color="neutral"
          variant="ghost"
          @click="emit('update:open', false)"
        >
          Cancel
        </UButton>
        <UButton :loading="saving" :disabled="!valid" @click="save">
          Save
        </UButton>
      </div>
    </template>
  </UModal>
</template>
