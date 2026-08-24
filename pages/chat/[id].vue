<script setup lang="ts">
import { roomLabel, roomTopic, useChat, type Message, type Room, type RoomMember } from '~/composables/useChat'
import { useRealtime, type RealtimeEvent } from '~/composables/useRealtime'
import { extractMessage } from '~/composables/useTodos'

definePageMeta({ middleware: 'auth' })

const route = useRoute()
const roomId = computed(() => route.params.id as string)
const topic = computed(() => roomTopic(roomId.value))

const chat = useChat()
const { subscribe, setView, othersIn, composersIn, connected, lost } = useRealtime()
const { user } = useAuth()
const toast = useToast()

const room = ref<Room | null>(null)
const members = ref<RoomMember[]>([])
const messages = ref<Message[]>([])
const pending = ref(true)
const replyTo = ref<Message | null>(null)
const editing = ref<Message | null>(null)
const scroller = ref<HTMLElement | null>(null)

/**
 * Read cursors by user, so a message can show who has seen it.
 *
 * Kept as seq rather than message id: comparing "has this person read at least
 * this far" is an ordering question, and ids do not order.
 */
const readSeq = ref<Record<string, string>>({})

const membersOpen = ref(false)
const membersBusy = ref(false)

const isSelf = (userId: string) => userId === user.value?.idp_id
const canWrite = computed(() => members.value.find(m => isSelf(m.userId))?.write ?? true)
/** Only a group room has a roster of its own, and only an admin may change it. */
const canManage = computed(() =>
  room.value?.kind === 'GROUP'
  && (room.value.createdBy === user.value?.idp_id
    || (members.value.find(m => isSelf(m.userId))?.admin ?? false)),
)
const label = computed(() => (room.value ? roomLabel(room.value, members.value) : 'Chat'))
const typing = computed(() => composersIn(topic.value))
const watching = computed(() => othersIn(topic.value))

function nameFor(userId: string): string {
  if (isSelf(userId)) return 'You'
  return members.value.find(m => m.userId === userId)?.username ?? 'Someone'
}

/** Who has read at least this far, by name. Excludes the sender themselves. */
function readersOf(message: Message): string[] {
  return Object.entries(readSeq.value)
    .filter(([userId, seq]) => !isSelf(userId)
      && userId !== message.senderId
      && BigInt(seq) >= BigInt(message.seq))
    .map(([userId]) => nameFor(userId))
}

function messageById(id: string | null): Message | null {
  return id ? (messages.value.find(m => m.id === id) ?? null) : null
}

async function scrollToBottom() {
  await nextTick()
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight
}

/** Marks the newest message read, if there is one and it is not our own. */
async function markNewestRead() {
  const newest = messages.value[messages.value.length - 1]
  if (!newest || isSelf(newest.senderId)) return
  try {
    await chat.markRead(roomId.value, newest.id)
  }
  catch {
    // A receipt that does not land is not worth interrupting the reader for.
  }
}

async function load() {
  pending.value = true
  try {
    const [r, m, msgs] = await Promise.all([
      chat.fetchRoom(roomId.value),
      chat.fetchMembers(roomId.value),
      chat.fetchMessages(roomId.value),
    ])
    room.value = r
    members.value = m
    messages.value = msgs
    await scrollToBottom()
    await markNewestRead()
  }
  catch (err) {
    toast.add({ title: 'Could not open chat', description: extractMessage(err), color: 'red' })
  }
  finally {
    pending.value = false
  }
}

/**
 * Pulls in whatever arrived after the newest message on screen.
 *
 * Used both for a live event and for the hub's `resync`, which is what it sends
 * when its replay buffer could not cover a reconnect — the two need the same
 * answer, and this is the only complete one.
 */
async function catchUp() {
  const newest = messages.value[messages.value.length - 1]
  try {
    const fresh = await chat.fetchMessages(roomId.value, newest ? { after: newest.seq } : {})
    if (!fresh.length) return

    const known = new Set(messages.value.map(m => m.id))
    messages.value = [...messages.value, ...fresh.filter(m => !known.has(m.id))]
    await scrollToBottom()
    await markNewestRead()
  }
  catch {
    // The next event or a reload will resolve it.
  }
}

/** Replaces one message in place — for an edit or a delete landing live. */
async function refreshMessage(messageId: string) {
  const index = messages.value.findIndex(m => m.id === messageId)
  if (index === -1) return
  const previous = messages.value[index - 1]
  try {
    const page = await chat.fetchMessages(roomId.value, {
      after: previous ? previous.seq : undefined,
      limit: 1,
    })
    const updated = page.find(m => m.id === messageId)
    if (updated) messages.value = messages.value.map(m => (m.id === messageId ? updated : m))
  }
  catch {
    // Leave the stale copy rather than blanking the line.
  }
}

function onEvent(event: RealtimeEvent) {
  switch (event.type) {
    case 'message.created':
      void catchUp()
      break
    case 'message.updated':
    case 'message.deleted':
      void refreshMessage(event.messageId as string)
      break
    case 'message.read':
      if (event.actorUserId) {
        readSeq.value = { ...readSeq.value, [event.actorUserId]: event.seq as string }
      }
      break
    case 'room.renamed':
      void chat.fetchRoom(roomId.value).then((r) => { room.value = r })
      break
    case 'room.members.changed':
      void reloadMembers()
      break
    case 'resync':
      void catchUp()
      break
    case 'revoked':
      toast.add({ title: 'You no longer have access to this conversation', color: 'orange' })
      void navigateTo('/chat')
      break
  }
}

async function send(body: string) {
  const parent = replyTo.value
  replyTo.value = null
  try {
    const message = await chat.sendMessage(roomId.value, body, parent?.id)
    // Appended locally: the sender's own event is suppressed as a self-echo, so
    // nothing else would put it on screen.
    messages.value = [...messages.value, message]
    await scrollToBottom()
  }
  catch (err) {
    toast.add({ title: 'Message not sent', description: extractMessage(err), color: 'red' })
  }
}

async function save(message: Message, body: string) {
  editing.value = null
  try {
    const updated = await chat.editMessage(roomId.value, message.id, body)
    messages.value = messages.value.map(m => (m.id === updated.id ? updated : m))
  }
  catch (err) {
    toast.add({ title: 'Could not save edit', description: extractMessage(err), color: 'red' })
  }
}

async function remove(message: Message) {
  try {
    await chat.deleteMessage(roomId.value, message.id)
    messages.value = messages.value.map(m =>
      m.id === message.id ? { ...m, body: null, deletedAt: new Date().toISOString() } : m,
    )
  }
  catch (err) {
    toast.add({ title: 'Could not delete', description: extractMessage(err), color: 'red' })
  }
}

async function reloadMembers() {
  try {
    members.value = await chat.fetchMembers(roomId.value)
  }
  catch (err) {
    toast.add({ title: 'Could not load members', description: extractMessage(err), color: 'red' })
  }
}

/** Runs a roster change, then re-reads it — the server is the authority. */
async function manageMembers(action: () => Promise<unknown>, failure: string) {
  membersBusy.value = true
  try {
    await action()
    await reloadMembers()
  }
  catch (err) {
    toast.add({ title: failure, description: extractMessage(err), color: 'red' })
  }
  finally {
    membersBusy.value = false
  }
}

function invite({ username, canInvite }: { username: string, canInvite: boolean }) {
  void manageMembers(
    () => chat.addMember(roomId.value, username, canInvite),
    'Could not invite',
  )
}

function setAccess({ userId, canInvite }: { userId: string, canInvite: boolean }) {
  void manageMembers(
    () => chat.setMemberAccess(roomId.value, userId, canInvite),
    'Could not change access',
  )
}

function removeMember(member: RoomMember) {
  void manageMembers(
    () => chat.leaveRoom(roomId.value, member.userId),
    'Could not remove member',
  )
}

async function leave() {
  const me = user.value?.idp_id
  if (!me) return
  membersBusy.value = true
  try {
    await chat.leaveRoom(roomId.value, me)
    await navigateTo('/chat')
  }
  catch (err) {
    toast.add({ title: 'Could not leave', description: extractMessage(err), color: 'red' })
    membersBusy.value = false
  }
}

function onComposing(active: boolean) {
  setView(topic.value, active ? 'composing' : 'viewing')
}

let unsubscribe: (() => void) | null = null

onMounted(() => {
  unsubscribe = subscribe(topic.value, onEvent)
  void load()
})

onBeforeUnmount(() => {
  unsubscribe?.()
})
</script>

<template>
  <div class="mx-auto flex h-[calc(100vh-4rem)] max-w-3xl flex-col">
    <header
      class="flex items-center gap-3 border-b border-gray-200 px-4 py-3 dark:border-white/10"
    >
      <UButton
        to="/chat"
        icon="i-lucide-arrow-left"
        variant="ghost"
        color="gray"
        size="sm"
      />
      <div class="min-w-0 flex-1">
        <h1 class="truncate text-base font-semibold">
          {{ label }}
        </h1>
        <p class="text-xs text-gray-400">
          {{ members.length }} {{ members.length === 1 ? 'member' : 'members' }}
        </p>
      </div>

      <ChatPresenceBar :members="watching" />

      <UButton
        icon="i-lucide-users"
        variant="ghost"
        color="gray"
        size="sm"
        title="Members"
        @click="membersOpen = true"
      />

      <!-- The dot is about this page's liveness, not the network's: it says
           whether what you are reading is still updating itself. -->
      <span
        class="h-2 w-2 shrink-0 rounded-full"
        :class="connected ? 'bg-green-500' : 'bg-gray-300'"
        :title="connected ? 'Live' : 'Reconnecting…'"
      />
    </header>

    <div
      v-if="lost"
      class="bg-orange-50 px-4 py-2 text-xs text-orange-700 dark:bg-orange-950/40 dark:text-orange-300"
    >
      Live updates stopped. Reload to catch up.
    </div>

    <div ref="scroller" class="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
      <div v-if="pending" class="space-y-3">
        <USkeleton v-for="i in 5" :key="i" class="h-10 w-2/3" />
      </div>

      <p v-else-if="!messages.length" class="py-12 text-center text-sm text-gray-400">
        No messages yet. Say something.
      </p>

      <ChatMessageItem
        v-for="message in messages"
        v-else
        :key="message.id"
        :message="message"
        :is-self="isSelf(message.senderId)"
        :reply-to="messageById(message.replyToId)"
        :sender-name="nameFor(message.senderId)"
        :read-by="readersOf(message)"
        :editable="isSelf(message.senderId)"
        @edit="editing = $event"
        @remove="remove"
      />
    </div>

    <ChatTypingIndicator :members="typing" />

    <ChatComposer
      :reply-to="replyTo"
      :editing="editing"
      :disabled="!canWrite"
      @send="send"
      @save="save"
      @composing="onComposing"
      @cancel="replyTo = null; editing = null"
    />

    <ChatMembersPanel
      v-if="room"
      v-model:open="membersOpen"
      :room="room"
      :members="members"
      :self-id="user?.idp_id ?? ''"
      :can-manage="canManage"
      :busy="membersBusy"
      @invite="invite"
      @set-access="setAccess"
      @remove="removeMember"
      @leave="leave"
    />
  </div>
</template>
