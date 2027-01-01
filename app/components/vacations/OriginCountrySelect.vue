<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { CountryOption } from "~/composables/useVacations";
import { useVacations, useOriginOverride } from "~/composables/useVacations";

const props = defineProps<{
  tripId: string;
  /** The trip's stored departure country (owner-set) — shown as the default
   *  when no override is active. */
  originCountry: CountryOption | null;
  /** Whichever country the currently-loaded trip response was actually
   *  computed from. */
  effectiveOriginCountry: CountryOption | null;
  originOverridden: boolean;
}>();

const { fetchCountries } = useVacations();
const toast = useToast();

// Shared (by tripId) with useOriginOverride() callers elsewhere on the page —
// this component only renders it, the page owns re-fetching when it changes.
const override = useOriginOverride(props.tripId);

const countries = ref<CountryOption[]>([]);
const loading = ref(false);

onMounted(async () => {
  loading.value = true;
  try {
    countries.value = await fetchCountries();
  } catch (err: unknown) {
    toast.add({
      title: "Could not load countries",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    loading.value = false;
  }
});

const items = computed(() =>
  countries.value.map((c) => ({ label: c.name, value: c.code })),
);

const placeholder = computed(() =>
  props.originCountry
    ? `Trip default: ${props.originCountry.name}`
    : "No departure country set",
);

function reset() {
  override.value = null;
}
</script>

<template>
  <div class="flex items-center gap-2 flex-wrap">
    <USelectMenu
      :model-value="override ?? undefined"
      :items="items"
      value-key="value"
      :loading="loading"
      :search-input="{ placeholder: 'Search countries…' }"
      :placeholder="placeholder"
      size="sm"
      class="w-56"
      @update:model-value="
        (v: string | undefined) => {
          override = v ?? null;
        }
      "
    />
    <!-- The override is per-viewer and session-only — this has to be
         unmissable, or someone will think they changed it for the group. -->
    <p
      v-if="originOverridden && effectiveOriginCountry"
      class="text-xs text-gray-500"
    >
      Showing departures from
      <strong>{{ effectiveOriginCountry.name }}</strong> — just for you.
      <button
        type="button"
        class="ml-1 font-medium text-primary-600 hover:underline dark:text-primary-400"
        @click="reset"
      >
        Reset
      </button>
    </p>
  </div>
</template>
