<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import {
  roomLabel,
  roomTopic,
  useChat,
  type Message,
  type Room,
  type RoomMember,
} from "~/composables/useChat";
import { useRealtime, type RealtimeEvent } from "~/composables/useRealtime";

/**
 * One chat room, whole. Used by /chat/[id] as a page and by the trip page as a
 * drawer, which is the reason it exists as a component rather than a page.
 *
 * It never measures the viewport and never navigates. The host sizes it — this
 * fills whatever box it is given — and the host decides what "you were removed
 * from this conversation" means, since going back to /chat is right for the
 * chat page and wrong for a drawer over a trip.
 */
const props = defineProps<{
  roomId: string;
  /** A back-to-list button. A drawer has its own way out. */
  showBack?: boolean;
}>();

const emit = defineEmits<{
  /** So a host can title itself, or read the unread count off the room. */
  loaded: [Room];
  /** Access ended, or the room's source resource was deleted. */
  revoked: [];
  left: [];
}>();

const roomId = computed(() => props.roomId);
const topic = computed(() => roomTopic(roomId.value));

const chat = useChat();
const { subscribe, setView, othersIn, composersIn, connected, lost } =
  useRealtime();
const { user } = useAuth();
const toast = useToast();

const room = ref<Room | null>(null);
const members = ref<RoomMember[]>([]);
const messages = ref<Message[]>([]);
const pending = ref(true);
const replyTo = ref<Message | null>(null);
const editing = ref<Message | null>(null);
const scroller = ref<HTMLElement | null>(null);
const membersOpen = ref(false);
const membersBusy = ref(false);

/**
 * Read cursors by user, so a message can show who has seen it.
 *
 * Kept as seq rather than message id: "has this person read at least this far"
 * is an ordering question, and ids do not order.
 */
const readSeq = ref<Record<string, string>>({});

const isSelf = (userId: string) => userId === user.value?.idpId;
const canWrite = computed(
  () => members.value.find((m) => isSelf(m.userId))?.write ?? true,
);

/** Only a group room has a roster of its own, and only an admin may change it. */
const canManage = computed(
  () =>
    room.value?.kind === "GROUP" &&
    (room.value.createdBy === user.value?.idpId ||
      (members.value.find((m) => isSelf(m.userId))?.admin ?? false)),
);

const label = computed(() =>
  room.value ? roomLabel(room.value, members.value) : "Chat",
);
const typing = computed(() => composersIn(topic.value));
const watching = computed(() => othersIn(topic.value));

/** Member names by user id, built once per roster instead of searched per message. */
const nameById = computed(
  () => new Map(members.value.map((m) => [m.userId, m.username])),
);

function nameFor(userId: string): string {
  if (isSelf(userId)) return "You";
  return nameById.value.get(userId) ?? "Someone";
}

/** Messages by id, for the quoted message above a reply. */
const messageIndex = computed(
  () => new Map(messages.value.map((m) => [m.id, m])),
);

function messageById(id: string | null): Message | null {
  return id ? (messageIndex.value.get(id) ?? null) : null;
}

const NO_READERS: string[] = [];
/** Last answer per message, so an unchanged list keeps its array identity. */
let previousReadBy = new Map<string, string[]>();

/**
 * Who has read at least as far as each message, by name (never the sender or
 * the viewer). One pass over the messages per change of cursors or messages,
 * and a message whose readers did not change keeps the same array, so its row
 * is not re-rendered by every unrelated live event.
 */
const readByMessage = computed(() => {
  const readers = Object.entries(readSeq.value)
    .filter(([userId]) => !isSelf(userId))
    .map(([userId, seq]) => ({
      userId,
      name: nameFor(userId),
      seq: BigInt(seq),
    }));
  const next = new Map<string, string[]>();
  for (const message of messages.value) {
    const seq = BigInt(message.seq);
    const names = readers
      .filter((r) => r.userId !== message.senderId && r.seq >= seq)
      .map((r) => r.name);
    const before = previousReadBy.get(message.id);
    const unchanged =
      before?.length === names.length && before.every((n, i) => n === names[i]);
    next.set(
      message.id,
      unchanged ? before! : names.length ? names : NO_READERS,
    );
  }
  previousReadBy = next;
  return next;
});

/**
 * Whether this message needs its sender's name above it.
 *
 * Consecutive messages from one person within a few minutes read as one turn,
 * so repeating the name on each would be noise.
 */
function startsTurn(message: Message, index: number): boolean {
  const previous = messages.value[index - 1];
  if (!previous || previous.senderId !== message.senderId) return true;
  const gap =
    new Date(message.createdAt).getTime() -
    new Date(previous.createdAt).getTime();
  return gap > 5 * 60 * 1000;
}

/** True when the reader is at the bottom, so new messages should follow them down. */
function atBottom(): boolean {
  const el = scroller.value;
  if (!el) return true;
  return el.scrollHeight - el.scrollTop - el.clientHeight < 120;
}

async function scrollToBottom(force = false) {
  if (!force && !atBottom()) return;
  await nextTick();
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight;
}

/** Marks the newest message read, if there is one and it is not our own. */
async function markNewestRead() {
  const newest = messages.value[messages.value.length - 1];
  if (!newest || isSelf(newest.senderId)) return;
  try {
    await chat.markRead(roomId.value, newest.id);
  } catch {
    // A receipt that does not land is not worth interrupting the reader for.
  }
}

async function load() {
  pending.value = true;
  try {
    const [r, m, msgs] = await Promise.all([
      chat.fetchRoom(roomId.value),
      chat.fetchMembers(roomId.value),
      chat.fetchMessages(roomId.value),
    ]);
    room.value = r;
    members.value = m;
    messages.value = msgs;
    emit("loaded", r);
    await scrollToBottom(true);
    await markNewestRead();
  } catch (err) {
    toast.add({
      title: "Could not open chat",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    pending.value = false;
  }
}

/**
 * Pulls in whatever arrived after the newest message on screen.
 *
 * Used for a live event and for the hub's `resync`, which it sends when its
 * replay buffer could not cover a reconnect. Both need the same answer, and
 * this is the only complete one.
 */
async function catchUp() {
  const newest = messages.value[messages.value.length - 1];
  try {
    const fresh = await chat.fetchMessages(
      roomId.value,
      newest ? { after: newest.seq } : {},
    );
    if (!fresh.length) return;

    const known = new Set(messages.value.map((m) => m.id));
    messages.value = [
      ...messages.value,
      ...fresh.filter((m) => !known.has(m.id)),
    ];
    await scrollToBottom();
    await markNewestRead();
  } catch {
    // The next event or a reload will resolve it.
  }
}

/** Replaces one message in place — for an edit or a delete landing live. */
async function refreshMessage(messageId: string) {
  const index = messages.value.findIndex((m) => m.id === messageId);
  if (index === -1) return;
  const previous = messages.value[index - 1];
  try {
    const page = await chat.fetchMessages(roomId.value, {
      after: previous ? previous.seq : undefined,
      limit: 1,
    });
    const updated = page.find((m) => m.id === messageId);
    if (updated)
      messages.value = messages.value.map((m) =>
        m.id === messageId ? updated : m,
      );
  } catch {
    // Leave the stale copy rather than blanking the line.
  }
}

async function reloadMembers() {
  try {
    members.value = await chat.fetchMembers(roomId.value);
  } catch (err) {
    toast.add({
      title: "Could not load members",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

// Set once this room is closed to us. Deleting a trip first revokes its shares,
// then closes the room, so both "revoked" and "room.deleted" arrive; only the
// first one gets a toast.
let closed = false;

function onEvent(event: RealtimeEvent) {
  switch (event.type) {
    case "message.created":
      void catchUp();
      break;
    case "message.updated":
    case "message.deleted":
      void refreshMessage(event.messageId as string);
      break;
    case "message.read":
      if (event.actorUserId) {
        readSeq.value = {
          ...readSeq.value,
          [event.actorUserId]: event.seq as string,
        };
      }
      break;
    case "room.renamed":
      void chat.fetchRoom(roomId.value).then((r) => {
        room.value = r;
      });
      break;
    case "room.members.changed":
      void reloadMembers();
      break;
    case "resync":
      void catchUp();
      break;
    case "revoked":
      if (closed) break;
      closed = true;
      toast.add({
        title: "You no longer have access to this conversation",
        color: "warning",
      });
      emit("revoked");
      break;
    // The trip (or whatever else this room hangs off) was deleted. Same
    // outcome as a revocation: there is nothing left to show.
    case "room.deleted":
      if (closed) break;
      closed = true;
      toast.add({ title: "This conversation is gone", color: "warning" });
      emit("revoked");
      break;
  }
}

async function send(body: string) {
  const parent = replyTo.value;
  replyTo.value = null;
  try {
    const message = await chat.sendMessage(roomId.value, body, parent?.id);
    // Appended locally: the sender's own event is suppressed as a self-echo, so
    // nothing else would put it on screen.
    messages.value = [...messages.value, message];
    await scrollToBottom(true);
  } catch (err) {
    toast.add({
      title: "Message not sent",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

async function save(message: Message, body: string) {
  editing.value = null;
  try {
    const updated = await chat.editMessage(roomId.value, message.id, body);
    messages.value = messages.value.map((m) =>
      m.id === updated.id ? updated : m,
    );
  } catch (err) {
    toast.add({
      title: "Could not save edit",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

async function remove(message: Message) {
  try {
    await chat.deleteMessage(roomId.value, message.id);
    messages.value = messages.value.map((m) =>
      m.id === message.id
        ? { ...m, body: null, deletedAt: new Date().toISOString() }
        : m,
    );
  } catch (err) {
    toast.add({
      title: "Could not delete",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

/** Runs a roster change, then re-reads it — the server is the authority. */
async function manageMembers(action: () => Promise<unknown>, failure: string) {
  membersBusy.value = true;
  try {
    await action();
    await reloadMembers();
  } catch (err) {
    toast.add({
      title: failure,
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    membersBusy.value = false;
  }
}

function invite({
  username,
  canInvite,
}: {
  username: string;
  canInvite: boolean;
}) {
  void manageMembers(
    () => chat.addMember(roomId.value, username, canInvite),
    "Could not invite",
  );
}

function setAccess({
  userId,
  canInvite,
}: {
  userId: string;
  canInvite: boolean;
}) {
  void manageMembers(
    () => chat.setMemberAccess(roomId.value, userId, canInvite),
    "Could not change access",
  );
}

function removeMember(member: RoomMember) {
  void manageMembers(
    () => chat.leaveRoom(roomId.value, member.userId),
    "Could not remove member",
  );
}

async function leave() {
  const me = user.value?.idpId;
  if (!me) return;
  membersBusy.value = true;
  try {
    await chat.leaveRoom(roomId.value, me);
    emit("left");
  } catch (err) {
    toast.add({
      title: "Could not leave",
      description: apiErrorMessage(err),
      color: "error",
    });
    membersBusy.value = false;
  }
}

function onComposing(active: boolean) {
  setView(topic.value, active ? "composing" : "viewing");
}

function startReply(message: Message) {
  editing.value = null;
  replyTo.value = message;
}

function startEdit(message: Message) {
  replyTo.value = null;
  editing.value = message;
}

let unsubscribe: (() => void) | null = null;

// Watched rather than mounted once: a host may keep this component alive and
// point it at a different room.
watch(topic, (next, previous) => {
  if (next === previous) return;
  closed = false;
  unsubscribe?.();
  unsubscribe = subscribe(next, onEvent);
  void load();
});

onMounted(() => {
  unsubscribe = subscribe(topic.value, onEvent);
  void load();
});

onBeforeUnmount(() => {
  unsubscribe?.();
});
</script>

<template>
  <div class="flex h-full min-h-0 w-full flex-col overflow-hidden">
    <header
      class="flex shrink-0 items-center gap-2 border-b border-gray-200 pb-3 dark:border-white/10"
    >
      <UButton
        v-if="showBack"
        to="/chat"
        icon="i-lucide-arrow-left"
        variant="ghost"
        color="neutral"
        aria-label="Back to chats"
      />

      <div class="min-w-0 flex-1">
        <h2 class="truncate text-base font-semibold leading-tight">
          {{ label }}
        </h2>
        <p class="truncate text-xs text-gray-400">
          <span v-if="typing.length"
            >{{ typing.map((t) => t.username).join(", ") }} typing…</span
          >
          <span v-else
            >{{ members.length }}
            {{ members.length === 1 ? "member" : "members" }}</span
          >
        </p>
      </div>

      <ChatPresenceBar :members="watching" class="hidden sm:flex" />

      <!-- The dot is about this page's liveness, not the network's: whether
           what you are reading is still updating itself. -->
      <span
        class="h-2 w-2 shrink-0 rounded-full"
        :class="connected ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'"
        :title="connected ? 'Live' : 'Reconnecting…'"
      />

      <UButton
        icon="i-lucide-users"
        variant="ghost"
        color="neutral"
        aria-label="Members"
        @click="membersOpen = true"
      />
    </header>

    <p
      v-if="lost"
      class="shrink-0 bg-orange-50 px-4 py-2 text-center text-xs text-orange-700 dark:bg-orange-950/40 dark:text-orange-300"
    >
      Live updates stopped. Reload to catch up.
    </p>

    <div
      ref="scroller"
      class="min-h-0 flex-1 space-y-2 overflow-y-auto px-1 py-4 sm:px-2"
    >
      <div v-if="pending" class="space-y-3">
        <USkeleton v-for="i in 5" :key="i" class="h-10 w-2/3" />
      </div>

      <p
        v-else-if="!messages.length"
        class="py-12 text-center text-sm text-gray-400"
      >
        No messages yet. Say something.
      </p>

      <!-- v-for lives on its own element: Vue gives v-if higher priority, so
           the two on one tag do not mean what they look like. -->
      <template v-else>
        <ChatMessageItem
          v-for="(message, index) in messages"
          :key="message.id"
          :message="message"
          :is-self="isSelf(message.senderId)"
          :reply-to="messageById(message.replyToId)"
          :sender-name="nameFor(message.senderId)"
          :show-sender="startsTurn(message, index)"
          :read-by="readByMessage.get(message.id) ?? NO_READERS"
          @edit="startEdit"
          @remove="remove"
          @reply="startReply"
        />
      </template>
    </div>

    <ChatTypingIndicator :members="typing" class="shrink-0 sm:hidden" />

    <div class="shrink-0">
      <ChatComposer
        :reply-to="replyTo"
        :editing="editing"
        :disabled="!canWrite"
        @send="send"
        @save="save"
        @composing="onComposing"
        @cancel="
          replyTo = null;
          editing = null;
        "
      />
    </div>

    <ChatMembersPanel
      v-if="room"
      v-model:open="membersOpen"
      :room="room"
      :members="members"
      :self-id="user?.idpId ?? ''"
      :can-manage="canManage"
      :busy="membersBusy"
      @invite="invite"
      @set-access="setAccess"
      @remove="removeMember"
      @leave="leave"
    />
  </div>
</template>
