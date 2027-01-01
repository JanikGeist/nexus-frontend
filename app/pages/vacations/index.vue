<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Trip } from "~/composables/useVacations";
import {
  useVacations,
  proposalTitle,
  tripStatusBadge,
} from "~/composables/useVacations";

const { fetchTrips, createTrip } = useVacations();
const { user } = useAuth();
const toast = useToast();
const router = useRouter();

const trips = ref<Trip[]>([]);
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    trips.value = await fetchTrips();
  } catch (err: unknown) {
    toast.add({
      title: "Could not load trips",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

onMounted(load);

// ── Create ────────────────────────────────────────────────────────────────────

const createOpen = ref(false);
const newName = ref("");
const creating = ref(false);

function openCreate() {
  newName.value = "";
  createOpen.value = true;
}

async function submitCreate() {
  const name = newName.value.trim();
  if (!name) return;
  creating.value = true;
  try {
    const trip = await createTrip({ name });
    createOpen.value = false;
    router.push(`/vacations/${trip.id}`);
  } catch (err: unknown) {
    toast.add({
      title: "Could not create trip",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    creating.value = false;
  }
}

function isOwner(trip: Trip): boolean {
  return trip.createdBy === user.value?.idpId;
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between gap-4 mb-6 flex-wrap">
      <div>
        <h1 class="text-2xl font-bold">Vacations</h1>
        <p class="text-sm text-gray-500">
          Plan a trip together — propose places, vote, decide.
        </p>
      </div>
      <UButton icon="i-lucide-plus" @click="openCreate"> New trip </UButton>
    </div>

    <div v-if="loading" class="flex justify-center py-12">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>

    <div v-else-if="trips.length === 0" class="text-center py-16">
      <UIcon
        name="i-lucide-map-pinned"
        class="w-10 h-10 text-gray-300 dark:text-gray-700 mx-auto mb-3"
      />
      <p class="font-medium mb-1">No trips yet</p>
      <p class="text-sm text-gray-500 mb-4">
        Create one and invite the people you're travelling with.
      </p>
      <UButton icon="i-lucide-plus" @click="openCreate"> New trip </UButton>
    </div>

    <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <NuxtLink
        v-for="trip in trips"
        :key="trip.id"
        :to="`/vacations/${trip.id}`"
        class="block"
      >
        <UCard
          class="h-full hover:ring-2 hover:ring-primary-500 transition-shadow cursor-pointer"
        >
          <template #header>
            <div class="flex items-center justify-between gap-2">
              <h2 class="font-medium truncate">
                {{ trip.name }}
              </h2>
              <UBadge
                :color="tripStatusBadge(trip.status).color"
                variant="subtle"
                size="xs"
              >
                {{ tripStatusBadge(trip.status).label }}
              </UBadge>
            </div>
          </template>
          <!-- A decided trip should say what was decided, not merely that it
               was, so the chosen destination headlines the card. -->
          <p
            v-if="trip.status === 'LOCKED' && trip.lockedProposal"
            class="flex items-center gap-1.5 mb-2 text-sm font-medium text-primary-600 dark:text-primary-400"
          >
            <UIcon name="i-lucide-map-pin" class="w-4 h-4 flex-shrink-0" />
            <span class="truncate">{{
              proposalTitle(trip.lockedProposal)
            }}</span>
          </p>
          <!-- Locked, but the winning proposal has since been deleted — say so
               rather than leaving a bare "Decided" badge with no destination. -->
          <p
            v-else-if="trip.status === 'LOCKED'"
            class="mb-2 text-sm italic text-gray-500"
          >
            Destination no longer available
          </p>

          <div class="flex items-center gap-3 text-xs text-gray-500">
            <span class="inline-flex items-center gap-1">
              <UIcon
                :name="isOwner(trip) ? 'i-lucide-crown' : 'i-lucide-users'"
                class="w-3 h-3"
              />
              {{ isOwner(trip) ? "You own this" : "Shared with you" }}
            </span>
            <span
              v-if="trip.anonymousVoting"
              class="inline-flex items-center gap-1"
            >
              <UIcon name="i-lucide-eye-off" class="w-3 h-3" />
              Anonymous
            </span>
          </div>
        </UCard>
      </NuxtLink>
    </div>

    <UModal
      v-model:open="createOpen"
      title="New trip"
      description="Give it a name — you can rename it later."
    >
      <template #body>
        <UFormField label="Trip name">
          <UInput
            v-model="newName"
            placeholder="Summer 2026"
            :maxlength="150"
            autofocus
            class="w-full"
            @keydown.enter="submitCreate"
          />
        </UFormField>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton color="neutral" variant="ghost" @click="createOpen = false">
            Cancel
          </UButton>
          <UButton
            :loading="creating"
            :disabled="!newName.trim()"
            @click="submitCreate"
          >
            Create
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
