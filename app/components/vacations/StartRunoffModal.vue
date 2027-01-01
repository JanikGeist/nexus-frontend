<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Proposal } from "~/composables/useVacations";
import {
  useVacations,
  netScore,
  proposalTitle,
} from "~/composables/useVacations";

const props = defineProps<{
  open: boolean;
  tripId: string;
  proposals: Proposal[];
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  started: [];
}>();

const { startRunoff } = useVacations();
const toast = useToast();

const chosen = ref<Set<string>>(new Set());
const saving = ref(false);

const ranked = computed(() =>
  [...props.proposals].sort((a, b) => netScore(b) - netScore(a)),
);

// A runoff is for a stalemate, so the proposals tied at the top are the
// natural finalists. With no tie there is nothing to break, but the top two
// is still the likeliest thing the owner wants.
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    const list = ranked.value;
    const top = list[0] ? netScore(list[0]) : 0;
    const tied = list.filter((p) => netScore(p) === top);
    chosen.value = new Set(
      (tied.length >= 2 ? tied : list.slice(0, 2)).map((p) => p.id),
    );
  },
);

function toggle(id: string) {
  const next = new Set(chosen.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  chosen.value = next;
}

async function confirm() {
  if (chosen.value.size < 2) return;
  saving.value = true;
  try {
    await startRunoff(props.tripId, [...chosen.value]);
    toast.add({ title: "Runoff started", color: "success" });
    emit("started");
    emit("update:open", false);
  } catch (err: unknown) {
    toast.add({
      title: "Could not start the runoff",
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
    title="Start a runoff"
    description="Pick the finalists. Everyone gets one vote among them; proposals and up/down votes freeze until you lock one in or cancel."
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="space-y-2 max-h-80 overflow-y-auto">
        <button
          v-for="proposal in ranked"
          :key="proposal.id"
          type="button"
          class="w-full flex items-center gap-3 rounded-lg border p-3 text-left transition-colors"
          :class="
            chosen.has(proposal.id)
              ? 'border-primary-500 bg-primary-50/50 dark:bg-primary-950/30'
              : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'
          "
          @click="toggle(proposal.id)"
        >
          <UCheckbox
            :model-value="chosen.has(proposal.id)"
            class="pointer-events-none"
          />
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium truncate">
              {{ proposalTitle(proposal) }}
            </p>
            <p class="text-xs text-gray-500">
              {{ proposal.upvotes }} up · {{ proposal.downvotes }} down
            </p>
          </div>
        </button>
      </div>
    </template>

    <template #footer>
      <div class="flex items-center justify-between gap-2 w-full">
        <span class="text-xs text-gray-500">
          {{ chosen.size }} finalist{{ chosen.size === 1 ? "" : "s" }}
        </span>
        <div class="flex gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            @click="emit('update:open', false)"
          >
            Cancel
          </UButton>
          <UButton
            :loading="saving"
            :disabled="chosen.size < 2"
            @click="confirm"
          >
            Start runoff
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
