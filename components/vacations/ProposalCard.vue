<script setup lang="ts">
import type { Proposal } from '~/composables/useVacations'
import { formatFlightTime, netScore, proposalTitle } from '~/composables/useVacations'

const props = defineProps<{
  proposal: Proposal
  selected?: boolean
  /** False for read-only members and for locked trips — hides vote/delete. */
  canVote?: boolean
  canDelete?: boolean
  isWinner?: boolean
  busy?: boolean
}>()

const emit = defineEmits<{
  select: []
  vote: [value: 'up' | 'down']
  unvote: []
  comments: []
  remove: []
}>()

const title = computed(() => proposalTitle(props.proposal))
const score = computed(() => netScore(props.proposal))

// The API omits `voters` entirely when the trip has anonymousVoting on, so
// presence is the signal — the rule itself stays owned by the backend.
const voters = computed(() => props.proposal.voters)

// Clicking the vote you already hold clears it, rather than re-sending it.
function onVote(value: 'up' | 'down') {
  const asStored = value === 'up' ? 'UP' : 'DOWN'
  if (props.proposal.myVote === asStored) emit('unvote')
  else emit('vote', value)
}
</script>

<template>
  <div
    class="rounded-xl border p-3 transition-all cursor-pointer"
    :class="selected
      ? 'border-primary-500 ring-2 ring-primary-200 dark:ring-primary-900 bg-primary-50/50 dark:bg-primary-950/30'
      : 'border-gray-200 dark:border-gray-800 hover:border-gray-300 dark:hover:border-gray-700'"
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
          :aria-label="proposal.myVote === 'UP' ? 'Remove your upvote' : 'Vote up'"
          @click="onVote('up')"
        />
        <span
          class="text-sm font-semibold tabular-nums"
          :class="score > 0 ? 'text-green-600' : score < 0 ? 'text-red-600' : 'text-gray-500'"
        >{{ score > 0 ? `+${score}` : score }}</span>
        <UButton
          icon="i-lucide-thumbs-down"
          :color="proposal.myVote === 'DOWN' ? 'error' : 'neutral'"
          :variant="proposal.myVote === 'DOWN' ? 'solid' : 'ghost'"
          size="xs"
          :disabled="!canVote || busy"
          :aria-label="proposal.myVote === 'DOWN' ? 'Remove your downvote' : 'Vote down'"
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
        </div>

        <div class="flex items-center gap-3 mt-1 text-xs text-gray-500 flex-wrap">
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-lucide-thumbs-up" class="w-3 h-3" />{{ proposal.upvotes }}
            <UIcon name="i-lucide-thumbs-down" class="w-3 h-3 ml-1" />{{ proposal.downvotes }}
          </span>

          <UTooltip :text="proposal.flightTimeFromGermany.note">
            <span class="inline-flex items-center gap-1">
              <UIcon name="i-lucide-plane" class="w-3 h-3" />
              ~{{ formatFlightTime(proposal.flightTimeFromGermany.minutes) }}
              from {{ proposal.flightTimeFromGermany.origin.code }}
            </span>
          </UTooltip>

          <button
            class="inline-flex items-center gap-1 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
            @click.stop="emit('comments')"
          >
            <UIcon name="i-lucide-message-circle" class="w-3 h-3" />
            {{ proposal.commentCount }}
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
