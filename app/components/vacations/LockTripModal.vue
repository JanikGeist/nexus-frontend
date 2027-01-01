<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Proposal, TripRunoff } from "~/composables/useVacations";
import {
  useVacations,
  netScore,
  proposalTitle,
} from "~/composables/useVacations";

const props = defineProps<{
  open: boolean;
  tripId: string;
  proposals: Proposal[];
  /** Set while a runoff is running: only its finalists can be locked in. */
  runoff?: TripRunoff | null;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  locked: [];
}>();

const { lockTrip } = useVacations();
const toast = useToast();

const chosenId = ref<string | null>(null);
const saving = ref(false);

const runoffVotes = (p: Proposal) => props.runoff?.tallies?.[p.id] ?? 0;

// Ranked so the group's favourite is the obvious default, but the owner has
// the final say — they can pick any proposal, or any finalist in a runoff.
const ranked = computed(() => {
  if (props.runoff) {
    return props.proposals
      .filter((p) => p.isFinalist)
      .sort(
        (a, b) => runoffVotes(b) - runoffVotes(a) || netScore(b) - netScore(a),
      );
  }
  return [...props.proposals].sort((a, b) => netScore(b) - netScore(a));
});

watch(
  () => props.open,
  (open) => {
    if (open) chosenId.value = ranked.value[0]?.id ?? null;
  },
);

async function confirm() {
  if (!chosenId.value) return;
  saving.value = true;
  try {
    await lockTrip(props.tripId, chosenId.value);
    toast.add({ title: "Destination locked in", color: "success" });
    emit("locked");
    emit("update:open", false);
  } catch (err: unknown) {
    toast.add({
      title: "Could not lock the trip",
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
    title="Lock in the destination"
    description="New proposals and votes stop once the trip is locked. Comments stay open, and you can reopen it later."
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <p
        v-if="ranked.length === 0"
        class="text-sm text-gray-500 py-4 text-center"
      >
        There are no proposals to choose from yet.
      </p>

      <div v-else class="space-y-2 max-h-80 overflow-y-auto">
        <button
          v-for="(proposal, i) in ranked"
          :key="proposal.id"
          type="button"
          class="w-full flex items-center gap-3 rounded-lg border p-3 text-left transition-colors"
          :class="
            chosenId === proposal.id
              ? 'border-primary-500 bg-primary-50/50 dark:bg-primary-950/30'
              : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'
          "
          @click="chosenId = proposal.id"
        >
          <URadioGroup
            :model-value="chosenId ?? ''"
            :items="[{ value: proposal.id }]"
            class="pointer-events-none"
          />
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium truncate">
              {{ proposalTitle(proposal) }}
            </p>
            <p v-if="runoff" class="text-xs text-gray-500">
              {{ runoffVotes(proposal) }} runoff vote{{
                runoffVotes(proposal) === 1 ? "" : "s"
              }}
            </p>
            <p v-else class="text-xs text-gray-500">
              {{ proposal.upvotes }} up · {{ proposal.downvotes }} down
            </p>
          </div>
          <UBadge
            v-if="i === 0 && (!runoff || runoffVotes(proposal) > 0)"
            size="xs"
            variant="subtle"
          >
            {{ runoff ? "Runoff leader" : "Most votes" }}
          </UBadge>
        </button>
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
        <UButton :loading="saving" :disabled="!chosenId" @click="confirm">
          Lock it in
        </UButton>
      </div>
    </template>
  </UModal>
</template>
