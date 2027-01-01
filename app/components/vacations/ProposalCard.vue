<script setup lang="ts">
import type { Proposal } from "~/composables/useVacations";
import {
  formatDistance,
  netScore,
  proposalTitle,
} from "~/composables/useVacations";

const props = defineProps<{
  proposal: Proposal;
  selected?: boolean;
  /** False for read-only members and for locked trips — hides vote/delete. */
  canVote?: boolean;
  canDelete?: boolean;
  isWinner?: boolean;
  busy?: boolean;
  /** Other members currently looking at this proposal, already formatted. */
  viewerLabel?: string;
  /** This proposal is a finalist in the trip's runoff (running or decided). */
  finalist?: boolean;
  /** The viewer may cast a runoff vote right now. */
  canRunoffVote?: boolean;
  /** The viewer's runoff vote is on this proposal. */
  runoffPicked?: boolean;
  /** Runoff votes for this finalist; undefined while the tally is hidden. */
  runoffVotes?: number;
  /** Who picked this finalist — only once decided, and never when anonymous. */
  runoffVoters?: string[];
}>();

const emit = defineEmits<{
  select: [];
  vote: [value: "up" | "down"];
  unvote: [];
  "runoff-vote": [];
  "runoff-unvote": [];
  comments: [];
  remove: [];
}>();

const title = computed(() => proposalTitle(props.proposal));
const score = computed(() => netScore(props.proposal));

// The API omits `voters` entirely when the trip has anonymousVoting on, so
// presence is the signal — the rule itself stays owned by the backend.
const voters = computed(() => props.proposal.voters);

const destination = computed(() => props.proposal.destination);

// Tooltip spells out which airport the number was actually measured from —
// a bare "1,798 km" invites the question "from where, exactly".
const distanceTooltip = computed(() => {
  const d = destination.value;
  if (d.distanceKm === null || !d.measuredFrom) return "";
  return `Straight-line distance from ${d.measuredFrom.name} (${d.measuredFrom.iata})`;
});

const hasComments = computed(() => props.proposal.commentCount > 0);
const commentLabel = computed(() => {
  const n = props.proposal.commentCount;
  if (n === 0) return "Comment";
  return n === 1 ? "1 comment" : `${n} comments`;
});

// Clicking the vote you already hold clears it, rather than re-sending it.
function onVote(value: "up" | "down") {
  const asStored = value === "up" ? "UP" : "DOWN";
  if (props.proposal.myVote === asStored) emit("unvote");
  else emit("vote", value);
}
</script>

<template>
  <div
    class="rounded-xl border p-3 transition-all cursor-pointer"
    :class="
      selected
        ? 'border-primary-500 ring-2 ring-primary-200 dark:ring-primary-900 bg-primary-50/50 dark:bg-primary-950/30'
        : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'
    "
    @click="emit('select')"
  >
    <div class="flex items-start gap-3">
      <!-- vote column -->
      <div class="flex flex-col items-center gap-0.5 flex-shrink-0" @click.stop>
        <UButton
          icon="i-lucide-thumbs-up"
          :color="proposal.myVote === 'UP' ? 'primary' : 'neutral'"
          :variant="proposal.myVote === 'UP' ? 'solid' : 'ghost'"
          size="xs"
          :disabled="!canVote || busy"
          :aria-label="
            proposal.myVote === 'UP' ? 'Remove your upvote' : 'Vote up'
          "
          @click="onVote('up')"
        />
        <span
          class="text-sm font-semibold tabular-nums"
          :class="
            score > 0
              ? 'text-green-600'
              : score < 0
                ? 'text-red-600'
                : 'text-gray-500'
          "
          >{{ score > 0 ? `+${score}` : score }}</span
        >
        <UButton
          icon="i-lucide-thumbs-down"
          :color="proposal.myVote === 'DOWN' ? 'error' : 'neutral'"
          :variant="proposal.myVote === 'DOWN' ? 'solid' : 'ghost'"
          size="xs"
          :disabled="!canVote || busy"
          :aria-label="
            proposal.myVote === 'DOWN' ? 'Remove your downvote' : 'Vote down'
          "
          @click="onVote('down')"
        />
      </div>

      <!-- body -->
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2">
          <h3 class="font-medium truncate">
            {{ title }}
          </h3>
          <UBadge v-if="isWinner" color="primary" size="xs" variant="subtle">
            Chosen
          </UBadge>
          <UBadge
            v-else-if="finalist"
            color="warning"
            size="xs"
            variant="subtle"
          >
            Finalist
          </UBadge>
          <UBadge
            v-if="runoffVotes !== undefined"
            color="warning"
            size="xs"
            variant="outline"
            class="tabular-nums"
          >
            {{ runoffVotes }} runoff vote{{ runoffVotes === 1 ? "" : "s" }}
          </UBadge>
          <UTooltip v-if="viewerLabel" :text="`${viewerLabel} looking at this`">
            <UIcon
              name="i-lucide-eye"
              class="w-3.5 h-3.5 text-primary-500 flex-shrink-0"
            />
          </UTooltip>
        </div>

        <!-- Passive stats only. The comment control used to live in this row at
             the same weight, which made an action look like one more statistic. -->
        <div
          class="flex items-center gap-3 mt-1 text-xs text-gray-500 flex-wrap"
        >
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-thumbs-up" class="w-3 h-3" />{{
              proposal.upvotes
            }}
            <UIcon name="i-lucide-thumbs-down" class="w-3 h-3 ml-1" />{{
              proposal.downvotes
            }}
          </span>

          <span
            v-if="destination.country"
            class="inline-flex items-center gap-1"
          >
            <UIcon name="i-lucide-map-pin" class="w-3 h-3" />
            {{ destination.country.name }}
          </span>

          <UTooltip
            v-if="destination.distanceKm !== null"
            :text="distanceTooltip"
          >
            <span class="inline-flex items-center gap-1">
              <UIcon name="i-lucide-ruler" class="w-3 h-3" />
              {{ formatDistance(destination.distanceKm) }}
            </span>
          </UTooltip>

          <UTooltip
            v-if="destination.airport"
            :text="`${destination.airport.name} — ${formatDistance(destination.airport.distanceKm)} from this spot`"
          >
            <span class="inline-flex items-center gap-1">
              <UIcon name="i-lucide-plane-landing" class="w-3 h-3" />
              {{ destination.airport.iata }}
            </span>
          </UTooltip>
        </div>

        <!-- A hand-off, not a stat — kept out of the passive row above, same
             reasoning the comments control below gets its own row for. This
             service doesn't do prices, dates, or itineraries; a real
             flight-search provider does. -->
        <a
          v-if="destination.searchUrl"
          :href="destination.searchUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1 mt-1.5 text-xs font-medium text-primary-600 hover:underline dark:text-primary-400"
          @click.stop
        >
          Check flights
          <UIcon name="i-lucide-external-link" class="w-3 h-3" />
        </a>

        <!-- The one vote a member gets in a runoff. Picking it again takes it
             back; picking another finalist moves it there. -->
        <div v-if="canRunoffVote" class="mt-2" @click.stop>
          <UButton
            :icon="runoffPicked ? 'i-lucide-check' : 'i-lucide-vote'"
            :color="runoffPicked ? 'warning' : 'neutral'"
            :variant="runoffPicked ? 'solid' : 'outline'"
            size="xs"
            :disabled="busy"
            @click="runoffPicked ? emit('runoff-unvote') : emit('runoff-vote')"
          >
            {{ runoffPicked ? "Your pick" : "Vote for this" }}
          </UButton>
        </div>

        <div v-if="runoffVoters?.length" class="flex flex-wrap gap-1 mt-2">
          <UBadge
            v-for="name in runoffVoters"
            :key="name"
            size="xs"
            variant="subtle"
            color="warning"
          >
            {{ name }}
          </UBadge>
        </div>

        <!-- Comments get their own row and a real button shape: a bordered pill
             with a full-size tap target, so it reads as something you press.
             It carries a word rather than a bare number — "2 comments" invites,
             a grey "0" does not. Once there are comments it tints to stand out
             from an empty thread at a glance. -->
        <div class="mt-2" @click.stop>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors min-h-8 sm:min-h-0"
            :class="
              hasComments
                ? 'border-primary-300 bg-primary-50 text-primary-700 hover:bg-primary-100 dark:border-primary-800 dark:bg-primary-950/50 dark:text-primary-300 dark:hover:bg-primary-900/50'
                : 'border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100'
            "
            :aria-label="
              hasComments
                ? `View ${proposal.commentCount} comment(s) on ${title}`
                : `Add the first comment on ${title}`
            "
            @click="emit('comments')"
          >
            <UIcon
              name="i-lucide-message-circle"
              class="w-4 h-4 flex-shrink-0"
            />
            {{ commentLabel }}
          </button>
        </div>

        <!-- Only rendered when the trip is NOT anonymous; the API decides. -->
        <div v-if="voters?.length" class="flex flex-wrap gap-1 mt-2">
          <UBadge
            v-for="voter in voters"
            :key="voter.userId"
            size="xs"
            variant="subtle"
            :color="voter.value === 'UP' ? 'success' : 'error'"
          >
            {{ voter.username }}
          </UBadge>
        </div>
      </div>

      <UButton
        v-if="canDelete"
        icon="i-lucide-trash-2"
        color="neutral"
        variant="ghost"
        size="xs"
        aria-label="Delete proposal"
        :disabled="busy"
        @click.stop="emit('remove')"
      />
    </div>
  </div>
</template>
