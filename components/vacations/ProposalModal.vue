<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { PlaceResult } from "~/composables/useVacations";
import { useVacations, formatCoords } from "~/composables/useVacations";

const props = defineProps<{
  open: boolean;
  tripId: string;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  created: [];
}>();

const { createProposal } = useVacations();
const toast = useToast();

const coords = ref<{ lat: number; lng: number } | null>(null);
const label = ref("");
/** Whether the name was typed rather than filled in from a search result — a
 *  search must not overwrite a name someone has already written. */
const labelDirty = ref(false);
const saving = ref(false);

// Manual entry is the fallback when tiles can't load; the map component reports
// that via its exposed tileError, so proposing still works without a basemap.
const mapRef = ref<{ tileError: boolean } | null>(null);

// Picking a search result already drops the pin; offering its name too makes a
// proposal one search away, since the name is otherwise the only thing left to
// fill in.
function onPlace(place: PlaceResult) {
  if (labelDirty.value) return;
  label.value = place.name;
}
const manualLat = ref("");
const manualLng = ref("");
const showManual = computed(() => mapRef.value?.tileError ?? false);

watch(
  () => props.open,
  (open) => {
    if (open) {
      coords.value = null;
      label.value = "";
      labelDirty.value = false;
      manualLat.value = "";
      manualLng.value = "";
    }
  },
);

watch([manualLat, manualLng], ([lat, lng]) => {
  const latNum = Number.parseFloat(lat);
  const lngNum = Number.parseFloat(lng);
  if (Number.isFinite(latNum) && Number.isFinite(lngNum)) {
    coords.value = { lat: latNum, lng: lngNum };
  }
});

const valid = computed(() => {
  const c = coords.value;
  if (!c) return false;
  return c.lat >= -90 && c.lat <= 90 && c.lng >= -180 && c.lng <= 180;
});

async function submit() {
  if (!coords.value || !valid.value) return;
  saving.value = true;
  try {
    await createProposal(props.tripId, {
      lat: coords.value.lat,
      lng: coords.value.lng,
      ...(label.value.trim() ? { label: label.value.trim() } : {}),
    });
    toast.add({ title: "Proposal added", color: "success" });
    emit("created");
    emit("update:open", false);
  } catch (err: unknown) {
    // The most likely rejection is the owner's per-user proposal cap (403).
    toast.add({
      title: "Could not add proposal",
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
    title="Propose a location"
    description="Pick a spot on the map, then give it a name."
    :ui="{ content: 'max-w-3xl' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="space-y-4">
        <LazyVacationsTripMap
          ref="mapRef"
          pick-mode
          :draft="coords"
          height="360px"
          @pick="coords = $event"
          @place="onPlace"
        />

        <div v-if="showManual" class="grid grid-cols-2 gap-3">
          <UFormField label="Latitude" hint="-90 to 90">
            <UInput v-model="manualLat" placeholder="38.72" />
          </UFormField>
          <UFormField label="Longitude" hint="-180 to 180">
            <UInput v-model="manualLng" placeholder="-9.14" />
          </UFormField>
        </div>

        <div class="flex items-center gap-2 text-sm">
          <UIcon name="i-lucide-map-pin" class="w-4 h-4 text-gray-400" />
          <span v-if="coords" class="tabular-nums">
            {{ formatCoords(coords.lat, coords.lng) }}
          </span>
          <span v-else class="text-gray-500">No location selected yet</span>
        </div>

        <UFormField label="Name" hint="Optional">
          <UInput
            :model-value="label"
            placeholder="Lisbon, that beach house, …"
            :maxlength="150"
            @update:model-value="
              (v: string | number) => {
                label = String(v);
                labelDirty = true;
              }
            "
          />
        </UFormField>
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
        <UButton :loading="saving" :disabled="!valid" @click="submit">
          Add proposal
        </UButton>
      </div>
    </template>
  </UModal>
</template>
