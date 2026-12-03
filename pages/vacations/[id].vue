<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import type { Proposal, TripDetail } from "~/composables/useVacations";
import {
  useVacations,
  useOriginOverride,
  netScore,
  proposalTitle,
  tripStatusBadge,
} from "~/composables/useVacations";
import { useTripLive, presenceLabel } from "~/composables/useTripLive";
import { roomTopic, useChat } from "~/composables/useChat";
import { useRealtime } from "~/composables/useRealtime";

// The map is the whole point of this page, so it uses the full screen width
// instead of the prose-width container every other page sits in.
definePageMeta({ layout: "wide" });

const route = useRoute();
const router = useRouter();
const toast = useToast();
const { user } = useAuth();
const {
  getTrip,
  renameTrip,
  deleteTrip,
  unlockTrip,
  deleteProposal,
  castVote,
  removeVote,
  cancelRunoff,
  castRunoffVote,
  removeRunoffVote,
  ensureTripChat,
} = useVacations();

const tripId = computed(() => route.params.id as string);
// Session-only, per-viewer "view departures from my country too" — see
// composables/useVacations.ts. Never persisted to the trip.
const originOverride = useOriginOverride(tripId.value);

const trip = ref<TripDetail | null>(null);
const loading = ref(true);
const busy = ref(false);
const selectedId = ref<string | null>(null);

// ── Overlays ──────────────────────────────────────────────────────────────────
// Declared up here rather than beside their handlers because the live channel's
// presence reporting reads them.

const proposalOpen = ref(false);
const settingsOpen = ref(false);
const accessOpen = ref(false);
const lockOpen = ref(false);
const runoffOpen = ref(false);
const commentsOpen = ref(false);
const commentProposal = ref<Proposal | null>(null);
const chatOpen = ref(false);

async function load() {
  try {
    trip.value = await getTrip(tripId.value, originOverride.value ?? undefined);
  } catch (err: unknown) {
    toast.add({
      title: "Could not load trip",
      description: apiErrorMessage(err),
      color: "error",
    });
    router.push("/vacations");
  } finally {
    loading.value = false;
  }
}

onMounted(load);
// Re-fetch (distances + search links only — country/airport info is
// override-independent) whenever the viewer changes their departure country.
watch(originOverride, load);

// ── Live channel ──────────────────────────────────────────────────────────────

// Someone else's vote, proposal or comment lands as an event; the response is
// simply to re-read the trip. Reloading rather than patching state by hand is
// what keeps the per-viewer shaping the API does — myVote, voters withheld
// under anonymousVoting, distances against this viewer's own origin override —
// from having to be reimplemented on the client.
let reloadTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleReload() {
  // A burst (a member posting a comment that then unfurls, or catching up after
  // a reconnect) should cost one fetch, not one per event.
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    void load();
  }, 250);
}

onBeforeUnmount(() => {
  if (reloadTimer) clearTimeout(reloadTimer);
});

const {
  members,
  connected,
  lost,
  pings,
  sendPing,
  setView,
  viewersOf,
  composersOf,
} = useTripLive(tripId.value, {
  onEvent: scheduleReload,
  onDeleted: () => {
    toast.add({
      title: "This trip was deleted by its owner",
      color: "warning",
    });
    router.push("/vacations");
  },
});

// ── Chat ──────────────────────────────────────────────────────────────────────

// The trip's chat lives in nexus-realtime as a room linked to this trip, so its
// members are the trip's members with nothing to keep in sync. It rides the
// shared realtime hub rather than the trip's own live channel above — two
// different streams, and merging them is the follow-up that retires src/live/.

const chatRoomId = computed(() => trip.value?.chatRoomId ?? null);
const chatUnread = ref(0);
const chatOpening = ref(false);

const { subscribe: subscribeHub } = useRealtime();
const { fetchRoom } = useChat();

/**
 * Opens the drawer, opening the room first if this trip has never had one.
 *
 * Heals a trip created while nexus-realtime was down, or one the backfill
 * missed. The call is idempotent, so there is no harm in it racing.
 */
async function openChat() {
  if (!trip.value) return;

  if (!chatRoomId.value) {
    chatOpening.value = true;
    try {
      const { chatRoomId: id } = await ensureTripChat(tripId.value);
      if (!id) throw new Error("No chat room");
      trip.value = { ...trip.value, chatRoomId: id };
    } catch (err: unknown) {
      toast.add({
        title: "Could not open the chat",
        description: apiErrorMessage(err),
        color: "error",
      });
      return;
    } finally {
      chatOpening.value = false;
    }
  }

  chatUnread.value = 0;
  chatOpen.value = true;
}

// Seed the badge from the server, then keep it live. The count is only ever
// zeroed by opening the drawer — the panel marks messages read itself.
let unsubscribeChat: (() => void) | null = null;

watch(
  chatRoomId,
  async (id) => {
    unsubscribeChat?.();
    unsubscribeChat = null;
    chatUnread.value = 0;
    if (!id) return;

    // A module-level singleton connection, so this adds a subscription rather
    // than a second EventSource, and self-echoes are already dropped for us.
    unsubscribeChat = subscribeHub(roomTopic(id), (event) => {
      if (event.type === "message.created" && !chatOpen.value)
        chatUnread.value += 1;
    });

    try {
      const room = await fetchRoom(id);
      if (!chatOpen.value) chatUnread.value = room.unread;
    } catch {
      // A missing badge is a worse header, not a broken page.
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => unsubscribeChat?.());

// Any member may ping, read-only ones included — it points at a spot rather
// than changing anything. Withheld once the live channel has given up, when a
// ping would go out to a page that can no longer show the answer.
const canPing = computed(() => !!trip.value && !lost.value);

async function handlePing(coords: { lat: number; lng: number }) {
  const result = await sendPing(coords);
  if (result === "failed") {
    toast.add({ title: "Could not send that ping", color: "error" });
  }
}

// What this viewer is on, so everyone else's roster can say so. The comment
// drawer wins over the map selection: it is the thing actually in front of them.
watchEffect(() => {
  if (commentsOpen.value && commentProposal.value) {
    setView({ kind: "comments", id: commentProposal.value.id });
  } else if (selectedId.value) {
    setView({ kind: "proposal", id: selectedId.value });
  } else {
    setView({ kind: "trip" });
  }
});

// ── Derived state ─────────────────────────────────────────────────────────────

const isOwner = computed(() => trip.value?.myAccess.owner ?? false);
const locked = computed(() => trip.value?.status === "LOCKED");
const inRunoff = computed(() => trip.value?.status === "RUNOFF");
const runoff = computed(() => trip.value?.runoff ?? null);
// Locked and runoff trips reject proposals/votes with a 409, so don't offer
// the controls.
const canAct = computed(
  () =>
    (trip.value?.myAccess.write ?? false) && trip.value?.status === "PLANNING",
);
const canRunoffVote = computed(
  () => (trip.value?.myAccess.write ?? false) && inRunoff.value,
);
const statusBadge = computed(() =>
  tripStatusBadge(trip.value?.status ?? "PLANNING"),
);

const runoffVotes = (p: Proposal) => runoff.value?.tallies?.[p.id];

// With a runoff on record the finalists lead, ordered by their runoff tally
// wherever this viewer may see it; everything else keeps the up/down order.
const ranked = computed(() =>
  [...(trip.value?.proposals ?? [])].sort((a, b) => {
    if (runoff.value && a.isFinalist !== b.isFinalist)
      return a.isFinalist ? -1 : 1;
    const byRunoff = (runoffVotes(b) ?? 0) - (runoffVotes(a) ?? 0);
    return byRunoff || netScore(b) - netScore(a);
  }),
);

function runoffVotersOf(proposal: Proposal): string[] {
  return (runoff.value?.results ?? [])
    .filter((r) => r.proposalId === proposal.id)
    .map((r) => r.username);
}

const winner = computed(
  () =>
    trip.value?.proposals.find((p) => p.id === trip.value?.lockedProposalId) ??
    null,
);

function canDeleteProposal(proposal: Proposal): boolean {
  return (
    trip.value?.status === "PLANNING" &&
    (proposal.createdBy === user.value?.idpId || isOwner.value)
  );
}

// ── Voting ────────────────────────────────────────────────────────────────────

async function vote(proposal: Proposal, value: "up" | "down") {
  busy.value = true;
  try {
    await castVote(tripId.value, proposal.id, value);
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Vote failed",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

async function unvote(proposal: Proposal) {
  busy.value = true;
  try {
    await removeVote(tripId.value, proposal.id);
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Could not remove vote",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

// ── Runoff ────────────────────────────────────────────────────────────────────

async function runoffVote(proposal: Proposal) {
  busy.value = true;
  try {
    await castRunoffVote(tripId.value, proposal.id);
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Vote failed",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

async function runoffUnvote() {
  busy.value = true;
  try {
    await removeRunoffVote(tripId.value);
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Could not remove vote",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

async function handleCancelRunoff() {
  busy.value = true;
  try {
    await cancelRunoff(tripId.value);
    await load();
    toast.add({ title: "Runoff cancelled", color: "success" });
  } catch (err: unknown) {
    toast.add({
      title: "Could not cancel the runoff",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

const runoffSummary = computed(() => {
  const r = runoff.value;
  if (!r) return "";
  const cast = r.votesCast === 1 ? "1 vote cast" : `${r.votesCast} votes cast`;
  const names = r.voters?.map((v) => v.username).join(", ");
  return names ? `${cast} so far: ${names}.` : `${cast} so far.`;
});

async function removeProposal(proposal: Proposal) {
  busy.value = true;
  try {
    await deleteProposal(tripId.value, proposal.id);
    if (selectedId.value === proposal.id) selectedId.value = null;
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Could not delete proposal",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

/** Mirrors the thread's unsent-draft state into this viewer's reported view. */
function reportComposing(composing: boolean) {
  const proposal = commentProposal.value;
  if (!proposal || !commentsOpen.value) return;
  setView({ kind: composing ? "composing" : "comments", id: proposal.id });
}

function openComments(proposal: Proposal) {
  commentProposal.value = proposal;
  commentsOpen.value = true;
}

async function handleUnlock() {
  busy.value = true;
  try {
    await unlockTrip(tripId.value);
    await load();
    toast.add({ title: "Trip reopened", color: "success" });
  } catch (err: unknown) {
    toast.add({
      title: "Could not reopen trip",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    busy.value = false;
  }
}

// ── Rename / delete ───────────────────────────────────────────────────────────

const renameOpen = ref(false);
const renameValue = ref("");
const renaming = ref(false);

function openRename() {
  renameValue.value = trip.value?.name ?? "";
  renameOpen.value = true;
}

async function submitRename() {
  const name = renameValue.value.trim();
  if (!name) return;
  renaming.value = true;
  try {
    await renameTrip(tripId.value, name);
    renameOpen.value = false;
    await load();
  } catch (err: unknown) {
    toast.add({
      title: "Could not rename trip",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    renaming.value = false;
  }
}

const deleteOpen = ref(false);
const deleting = ref(false);

async function submitDelete() {
  deleting.value = true;
  try {
    await deleteTrip(tripId.value);
    toast.add({ title: "Trip deleted", color: "success" });
    router.push("/vacations");
  } catch (err: unknown) {
    toast.add({
      title: "Could not delete trip",
      description: apiErrorMessage(err),
      color: "error",
    });
    deleting.value = false;
  }
}

const ownerMenu = computed(() => [
  [
    { label: "Rename", icon: "i-lucide-pencil", onSelect: openRename },
    {
      label: "Settings",
      icon: "i-lucide-settings",
      onSelect: () => {
        settingsOpen.value = true;
      },
    },
  ],
  [
    {
      label: "Delete trip",
      icon: "i-lucide-trash-2",
      color: "error" as const,
      onSelect: () => {
        deleteOpen.value = true;
      },
    },
  ],
]);
</script>

<template>
  <div>
    <div v-if="loading" class="flex justify-center py-16">
      <UIcon
        name="i-lucide-loader-circle"
        class="animate-spin text-2xl text-gray-400"
      />
    </div>

    <template v-else-if="trip">
      <!-- header -->
      <div class="flex items-start justify-between gap-4 mb-5 flex-wrap">
        <div class="min-w-0">
          <div class="flex items-center gap-2 mb-1">
            <UButton
              to="/vacations"
              icon="i-lucide-arrow-left"
              variant="ghost"
              color="neutral"
              size="xs"
              aria-label="Back to trips"
            />
            <h1 class="text-2xl font-bold truncate">
              {{ trip.name }}
            </h1>
            <UBadge :color="statusBadge.color" variant="subtle" size="sm">
              {{ statusBadge.label }}
            </UBadge>
          </div>
          <p
            v-if="trip.maxProposalsPerUser || trip.anonymousVoting"
            class="text-xs text-gray-500 ml-9"
          >
            <span v-if="trip.maxProposalsPerUser"
              >Max {{ trip.maxProposalsPerUser }} proposal(s) each</span
            >
            <span v-if="trip.maxProposalsPerUser && trip.anonymousVoting">
              ·
            </span>
            <span v-if="trip.anonymousVoting">Anonymous voting</span>
          </p>
        </div>

        <div class="flex items-center gap-2">
          <VacationsPresenceBar
            :members="members"
            :current-user-id="user?.idpId"
            :connected="connected"
            :lost="lost"
          />
          <UChip :show="chatUnread > 0" :text="chatUnread" size="lg">
            <UButton
              icon="i-lucide-message-circle"
              variant="ghost"
              color="neutral"
              size="sm"
              :loading="chatOpening"
              @click="openChat"
            >
              Chat
            </UButton>
          </UChip>
          <UButton
            icon="i-lucide-users"
            variant="ghost"
            color="neutral"
            size="sm"
            @click="accessOpen = true"
          >
            Access
          </UButton>
          <template v-if="isOwner">
            <UButton
              v-if="trip.status === 'PLANNING'"
              icon="i-lucide-swords"
              variant="ghost"
              size="sm"
              :disabled="trip.proposals.length < 2"
              @click="runoffOpen = true"
            >
              Runoff
            </UButton>
            <UButton
              v-if="inRunoff"
              icon="i-lucide-x"
              variant="ghost"
              color="neutral"
              size="sm"
              :loading="busy"
              @click="handleCancelRunoff"
            >
              Cancel runoff
            </UButton>
            <UButton
              v-if="!locked"
              icon="i-lucide-lock"
              variant="soft"
              size="sm"
              :disabled="trip.proposals.length === 0"
              @click="lockOpen = true"
            >
              Lock in
            </UButton>
            <UButton
              v-else
              icon="i-lucide-lock-open"
              variant="soft"
              size="sm"
              :loading="busy"
              @click="handleUnlock"
            >
              Reopen
            </UButton>
            <UDropdownMenu :items="ownerMenu">
              <UButton
                icon="i-lucide-ellipsis-vertical"
                variant="ghost"
                color="neutral"
                size="sm"
              />
            </UDropdownMenu>
          </template>
        </div>
      </div>

      <UAlert
        v-if="inRunoff && runoff"
        icon="i-lucide-swords"
        color="warning"
        variant="subtle"
        :title="`Runoff: ${runoff.finalistIds.length} finalists, one vote each`"
        :description="`${runoffSummary} The result stays hidden until the trip is locked. Comments are still open.`"
        class="mb-5"
      />

      <UAlert
        v-if="locked && winner"
        icon="i-lucide-party-popper"
        color="primary"
        variant="subtle"
        :title="`Destination: ${proposalTitle(winner)}`"
        description="Proposals and votes are frozen. Comments are still open."
        class="mb-5"
      />

      <!-- Split view. On lg+ both columns fill the viewport below the header, so
           a wide screen gets a big map instead of a fixed 520px letterbox; the
           proposal list scrolls independently beside it. Below lg it stacks,
           with the map at a fraction of viewport height so the proposals stay
           reachable without a long scroll on a phone. -->
      <div
        class="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_26rem] gap-5 lg:h-[calc(100vh-14rem)]"
      >
        <div class="order-1 h-[55vh] min-h-80 lg:h-full">
          <LazyVacationsTripMap
            :proposals="trip.proposals"
            :selected-id="selectedId"
            :locked-proposal-id="trip.lockedProposalId"
            :pings="pings"
            :can-ping="canPing"
            height="100%"
            @select="selectedId = $event"
            @deselect="selectedId = null"
            @ping="handlePing"
          />
        </div>

        <div class="order-2 flex flex-col gap-3 lg:h-full lg:min-h-0">
          <div class="flex items-center justify-between gap-2">
            <h2 class="font-medium">
              Proposals
              <span class="text-gray-400 font-normal"
                >({{ trip.proposals.length }})</span
              >
            </h2>
            <UButton
              v-if="canAct"
              icon="i-lucide-map-pin-plus"
              size="sm"
              @click="proposalOpen = true"
            >
              Propose
            </UButton>
          </div>

          <VacationsOriginCountrySelect
            :trip-id="trip.id"
            :origin-country="trip.originCountry"
            :effective-origin-country="trip.effectiveOriginCountry"
            :origin-overridden="trip.originOverridden"
          />

          <p
            v-if="trip.proposals.length === 0"
            class="text-sm text-gray-500 text-center py-10 border border-dashed border-gray-200 dark:border-gray-800 rounded-xl"
          >
            No proposals yet.<br />
            <span v-if="canAct"
              >Pick a spot on the map to add the first one.</span
            >
          </p>

          <div
            v-else
            class="space-y-2 lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:pr-1"
          >
            <VacationsProposalCard
              v-for="proposal in ranked"
              :key="proposal.id"
              :proposal="proposal"
              :selected="selectedId === proposal.id"
              :can-vote="canAct"
              :can-delete="canDeleteProposal(proposal)"
              :is-winner="proposal.id === trip.lockedProposalId"
              :finalist="proposal.isFinalist"
              :can-runoff-vote="canRunoffVote && proposal.isFinalist"
              :runoff-picked="runoff?.myVote === proposal.id"
              :runoff-votes="
                proposal.isFinalist ? runoffVotes(proposal) : undefined
              "
              :runoff-voters="runoffVotersOf(proposal)"
              :class="inRunoff && !proposal.isFinalist ? 'opacity-50' : ''"
              :busy="busy"
              :viewer-label="presenceLabel(viewersOf(proposal.id))"
              @select="
                selectedId = selectedId === proposal.id ? null : proposal.id
              "
              @vote="vote(proposal, $event)"
              @unvote="unvote(proposal)"
              @runoff-vote="runoffVote(proposal)"
              @runoff-unvote="runoffUnvote"
              @comments="openComments(proposal)"
              @remove="removeProposal(proposal)"
            />
          </div>

          <VacationsDataCredit v-if="trip.proposals.length > 0" />
        </div>
      </div>

      <!-- overlays -->
      <VacationsProposalModal
        v-model:open="proposalOpen"
        :trip-id="trip.id"
        @created="load"
      />
      <VacationsTripSettingsModal
        v-if="isOwner"
        v-model:open="settingsOpen"
        :trip="trip"
        @saved="load"
      />
      <VacationsTripAccessModal
        v-model:open="accessOpen"
        :trip-id="trip.id"
        :trip-name="trip.name"
        :is-owner="isOwner"
      />
      <VacationsLockTripModal
        v-if="isOwner"
        v-model:open="lockOpen"
        :trip-id="trip.id"
        :proposals="trip.proposals"
        :runoff="inRunoff ? runoff : null"
        @locked="load"
      />
      <VacationsStartRunoffModal
        v-if="isOwner"
        v-model:open="runoffOpen"
        :trip-id="trip.id"
        :proposals="trip.proposals"
        @started="load"
      />
      <VacationsTripChatDrawer
        v-if="chatRoomId"
        v-model:open="chatOpen"
        :room-id="chatRoomId"
        :trip-name="trip.name"
      />
      <VacationsCommentThread
        v-model:open="commentsOpen"
        :trip-id="trip.id"
        :proposal="commentProposal"
        :current-user-id="user?.idpId ?? ''"
        :is-owner="isOwner"
        :typing-label="
          commentProposal ? presenceLabel(composersOf(commentProposal.id)) : ''
        "
        @changed="load"
        @composing="reportComposing"
      />

      <UModal v-model:open="renameOpen" title="Rename trip">
        <template #body>
          <UFormField label="Trip name">
            <UInput
              v-model="renameValue"
              :maxlength="150"
              autofocus
              class="w-full"
              @keydown.enter="submitRename"
            />
          </UFormField>
        </template>
        <template #footer>
          <div class="flex justify-end gap-2 w-full">
            <UButton
              color="neutral"
              variant="ghost"
              @click="renameOpen = false"
            >
              Cancel
            </UButton>
            <UButton
              :loading="renaming"
              :disabled="!renameValue.trim()"
              @click="submitRename"
            >
              Save
            </UButton>
          </div>
        </template>
      </UModal>

      <UModal
        v-model:open="deleteOpen"
        title="Delete this trip?"
        description="Every proposal, vote and comment goes with it, and everyone loses access. This cannot be undone."
      >
        <template #footer>
          <div class="flex justify-end gap-2 w-full">
            <UButton
              color="neutral"
              variant="ghost"
              @click="deleteOpen = false"
            >
              Cancel
            </UButton>
            <UButton color="error" :loading="deleting" @click="submitDelete">
              Delete trip
            </UButton>
          </div>
        </template>
      </UModal>
    </template>
  </div>
</template>
