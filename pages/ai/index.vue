<script setup lang="ts">
import type {
  ActivityOutcome,
  AiActivity,
  AiApproval,
  AiConnection,
  AiPermission,
  ConnectSetup,
  RiskAcknowledgment,
} from '~/composables/useConnectedAi'

const toast = useToast()
const api = useConnectedAi()

const setup = ref<ConnectSetup | null>(null)
const notice = ref<RiskAcknowledgment | null>(null)
const connections = ref<AiConnection[]>([])
const loading = ref(true)
const loadError = ref<string | null>(null)
const busyId = ref<string | null>(null)
const accepting = ref(false)
const confirmAllOpen = ref(false)
const disconnectingAll = ref(false)

const switching = ref<string | null>(null)
const approvals = ref<AiApproval[]>([])
const activity = ref<AiActivity[]>([])
const activityCursor = ref<string | null>(null)
const activityAgent = ref<string>('all')
const loadingActivity = ref(false)
const loadingMore = ref(false)

const pending = computed(() => connections.value.filter(c => c.status === 'PENDING'))
const anyLeft = computed(() => connections.value.some(c => c.status !== 'BLOCKED'))

const clients = [
  {
    name: 'claude.ai and Claude Desktop',
    steps: 'Settings → Connectors → Add custom connector, paste the URL, then sign in to Nexus when asked.',
  },
  {
    name: 'Claude Code',
    command: (url: string) => `claude mcp add --transport http nexus ${url}`,
    steps: 'Run the command, then /mcp in Claude Code and choose nexus to sign in.',
  },
]

const agentOptions = computed(() => [
  { label: 'All agents', value: 'all' },
  ...connections.value.map(c => ({ label: `${aiClientLabel(c)} (${c.clientHost})`, value: c.clientId })),
])

async function loadActivity() {
  loadingActivity.value = true
  try {
    const page = await api.fetchActivity({
      limit: 25,
      ...(activityAgent.value !== 'all' ? { clientId: activityAgent.value } : {}),
    })
    activity.value = page.items
    activityCursor.value = page.nextCursor
  }
  finally {
    loadingActivity.value = false
  }
}

async function loadMoreActivity() {
  if (!activityCursor.value) return
  loadingMore.value = true
  try {
    const page = await api.fetchActivity({
      limit: 25,
      cursor: activityCursor.value,
      ...(activityAgent.value !== 'all' ? { clientId: activityAgent.value } : {}),
    })
    activity.value = [...activity.value, ...page.items]
    activityCursor.value = page.nextCursor
  }
  catch (err) {
    toast.add({ title: 'Could not load more activity', description: extractMessage(err), color: 'error' })
  }
  finally {
    loadingMore.value = false
  }
}

watch(activityAgent, () => {
  loadActivity().catch(err => toast.add({ title: 'Could not load the activity', description: extractMessage(err), color: 'error' }))
})

async function load() {
  loadError.value = null
  try {
    const [s, n, c, a] = await Promise.all([
      api.fetchSetup(),
      api.fetchAcknowledgment(),
      api.fetchConnections(),
      api.fetchApprovals(),
      loadActivity(),
    ])
    approvals.value = a.items
    setup.value = s
    notice.value = n
    connections.value = c.items
  }
  catch (err) {
    loadError.value = extractMessage(err)
  }
  finally {
    loading.value = false
  }
}

// A new agent shows up here the moment it first calls Nexus; refreshing while
// the page is open means the user doesn't have to reload to confirm it.
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  load()
  timer = setInterval(async () => {
    try {
      connections.value = (await api.fetchConnections()).items
      approvals.value = (await api.fetchApprovals()).items
      // Only the first page refreshes itself; once more is loaded, the list stays put.
      if (activity.value.length <= 25) await loadActivity()
    }
    catch {
      // The next tick or a reload will show the error.
    }
  }, 15_000)
})
onUnmounted(() => clearInterval(timer))

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.add({ title: 'Copied', color: 'success' })
  }
  catch {
    toast.add({ title: 'Copy failed: select the text and copy it yourself', color: 'error' })
  }
}

async function acceptNotice() {
  if (!notice.value) return
  accepting.value = true
  try {
    notice.value = await api.accept(notice.value.currentVersion)
  }
  catch (err) {
    toast.add({ title: 'Could not save that', description: extractMessage(err), color: 'error' })
    notice.value = await api.fetchAcknowledgment().catch(() => notice.value)
  }
  finally {
    accepting.value = false
  }
}

async function changeStatus(connection: AiConnection, status: 'ACTIVE' | 'BLOCKED') {
  busyId.value = connection.id
  try {
    const updated = await api.setStatus(connection.id, status)
    connections.value = connections.value.map(c => (c.id === updated.id ? updated : c))
    const name = aiClientLabel(connection)
    toast.add({
      title: status === 'BLOCKED' ? `${name} disconnected` : `${name} can use Nexus now`,
      color: status === 'BLOCKED' ? 'neutral' : 'success',
    })
  }
  catch (err) {
    toast.add({ title: 'Could not change that connection', description: extractMessage(err), color: 'error' })
  }
  finally {
    busyId.value = null
  }
}

async function switchPermission(connection: AiConnection, permission: AiPermission, enabled: boolean) {
  switching.value = `${connection.id}/${permission.scope}`
  try {
    const updated = await api.setPermission(connection.id, permission.scope, enabled)
    connections.value = connections.value.map(c => (c.id === updated.id ? updated : c))
  }
  catch (err) {
    toast.add({ title: 'Could not change that permission', description: extractMessage(err), color: 'error' })
  }
  finally {
    switching.value = null
  }
}

async function disconnectEverything() {
  disconnectingAll.value = true
  try {
    await api.disconnectAll()
    connections.value = (await api.fetchConnections()).items
    confirmAllOpen.value = false
    toast.add({ title: 'All AI agents disconnected', color: 'neutral' })
  }
  catch (err) {
    toast.add({ title: 'Could not disconnect', description: extractMessage(err), color: 'error' })
  }
  finally {
    disconnectingAll.value = false
  }
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso))
}

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'medium' })

function agentName(item: AiActivity): string {
  return aiClientLabel(item)
}

const OUTCOME: Record<ActivityOutcome, { label: string, color: 'success' | 'warning' | 'error' | 'neutral' | 'info' }> = {
  OK: { label: 'Done', color: 'success' },
  TERMS: { label: 'Terms not accepted', color: 'warning' },
  PENDING: { label: 'Not confirmed', color: 'warning' },
  BLOCKED: { label: 'Disconnected', color: 'neutral' },
  SWITCHED_OFF: { label: 'Permission off', color: 'neutral' },
  PERMISSION_MISSING: { label: 'Asked for permission', color: 'info' },
  APPROVAL_NEEDED: { label: 'Waiting for your OK', color: 'warning' },
  DENIED: { label: 'Not approved', color: 'neutral' },
  INVALID_INPUT: { label: 'Invalid request', color: 'warning' },
  API_ERROR: { label: 'Service error', color: 'error' },
  ERROR: { label: 'Failed', color: 'error' },
}

const STATUS = {
  PENDING: { label: 'Waiting for you', color: 'warning' },
  ACTIVE: { label: 'Connected', color: 'success' },
  BLOCKED: { label: 'Disconnected', color: 'neutral' },
} as const
</script>

<template>
  <div class="max-w-2xl mx-auto space-y-6">
    <div>
      <h1 class="text-2xl font-bold">
        Connected AI
      </h1>
      <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">
        Let an AI agent like Claude read and change your Nexus data for you, and decide which agents may do that.
      </p>
    </div>

    <UAlert
      v-if="loadError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="This page could not be loaded"
      :description="loadError"
    />

    <template v-else-if="!loading">
      <UCard v-if="approvals.length > 0">
        <template #header>
          <h2 class="text-base font-semibold">
            Waiting for your OK
          </h2>
        </template>
        <ul class="divide-y divide-gray-200 dark:divide-gray-800 -my-2">
          <li v-for="approval in approvals" :key="approval.id" class="py-2 flex flex-wrap items-center gap-3">
            <UIcon name="i-lucide-shield-alert" class="w-5 h-5 text-amber-500" />
            <div class="flex-1 min-w-0">
              <p class="text-sm">
                <span class="font-medium">{{ aiClientLabel(approval) }}</span> wants to run
                <span class="font-mono text-xs">{{ approval.tool }}</span>
              </p>
              <p class="text-xs text-gray-500 dark:text-gray-400">
                Asked {{ formatDate(approval.createdAt) }}
              </p>
            </div>
            <UButton size="sm" color="warning" :to="`/ai/approvals/${approval.id}`">
              Review
            </UButton>
          </li>
        </ul>
      </UCard>

      <UAlert
        v-if="pending.length > 0"
        color="warning"
        variant="subtle"
        icon="i-lucide-shield-question"
        :title="pending.length === 1 ? 'A new AI agent is waiting for your confirmation' : `${pending.length} new AI agents are waiting for your confirmation`"
        description="It can't do anything until you confirm it below. If you didn't connect it, disconnect it."
      />

      <UCard>
        <template #header>
          <h2 class="text-base font-semibold">
            Connect an AI agent
          </h2>
        </template>

        <div class="space-y-4">
          <div>
            <p class="text-sm font-medium mb-1.5">
              Connector URL
            </p>
            <div class="flex gap-2">
              <UInput :model-value="setup?.connectorUrl" readonly class="flex-1 font-mono" aria-label="Connector URL" />
              <UButton icon="i-lucide-copy" variant="outline" aria-label="Copy the connector URL" @click="copy(setup?.connectorUrl ?? '')" />
            </div>
          </div>

          <div v-for="client in clients" :key="client.name" class="space-y-1.5">
            <p class="text-sm font-medium">
              {{ client.name }}
            </p>
            <p class="text-sm text-gray-500 dark:text-gray-400">
              {{ client.steps }}
            </p>
            <div v-if="client.command && setup" class="flex gap-2">
              <code class="flex-1 min-w-0 overflow-x-auto whitespace-nowrap rounded-md bg-gray-100 dark:bg-gray-800 px-3 py-2 text-xs">{{ client.command(setup.connectorUrl) }}</code>
              <UButton icon="i-lucide-copy" variant="outline" aria-label="Copy the command" @click="copy(client.command(setup.connectorUrl))" />
            </div>
          </div>

          <p class="text-xs text-gray-500 dark:text-gray-400">
            The first time an agent connects, you sign in to Nexus and choose what it may do. It can only act after you accepted the notice below and confirmed it here.
          </p>
        </div>
      </UCard>

      <UCard v-if="notice">
        <template #header>
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-base font-semibold">
              Before you connect
            </h2>
            <UBadge v-if="notice.accepted" color="success" variant="subtle" icon="i-lucide-check">
              Accepted
            </UBadge>
          </div>
        </template>

        <ul class="list-disc pl-5 space-y-2 text-sm">
          <li v-for="(paragraph, i) in notice.notice" :key="i">
            {{ paragraph }}
          </li>
        </ul>

        <template #footer>
          <p v-if="notice.accepted && notice.acceptedAt" class="text-sm text-gray-500 dark:text-gray-400">
            You accepted this on {{ formatDate(notice.acceptedAt) }}.
          </p>
          <div v-else class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-sm text-gray-500 dark:text-gray-400">
              No AI agent can use Nexus for you until you accept this.
            </p>
            <UButton :loading="accepting" icon="i-lucide-check" @click="acceptNotice">
              I understand
            </UButton>
          </div>
        </template>
      </UCard>

      <UCard>
        <template #header>
          <div class="flex items-center justify-between gap-3">
            <h2 class="text-base font-semibold">
              Your AI agents
            </h2>
            <UButton
              v-if="anyLeft"
              color="error"
              variant="ghost"
              size="sm"
              icon="i-lucide-unplug"
              @click="confirmAllOpen = true"
            >
              Disconnect all
            </UButton>
          </div>
        </template>

        <p v-if="connections.length === 0" class="text-sm text-gray-500 dark:text-gray-400">
          No AI agent has connected yet. Once one does, it shows up here and waits for you to confirm it.
        </p>

        <ul v-else class="divide-y divide-gray-200 dark:divide-gray-800 -my-2">
          <li v-for="connection in connections" :key="connection.id" class="py-3 flex flex-wrap items-start gap-3">
            <UIcon name="i-lucide-bot" class="w-5 h-5 mt-0.5 shrink-0 text-gray-400" />
            <div class="flex-1 min-w-0">
              <div class="flex flex-wrap items-center gap-2 min-w-0">
                <p class="font-medium truncate max-w-full">
                  {{ aiClientLabel(connection) }}
                </p>
                <UBadge :color="STATUS[connection.status].color" variant="subtle" size="sm">
                  {{ STATUS[connection.status].label }}
                </UBadge>
              </div>
              <p class="text-xs text-gray-500 dark:text-gray-400 truncate" :title="connection.clientId">
                {{ connection.clientId }}
              </p>
              <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Connected {{ formatDate(connection.connectedAt) }} · last used {{ formatDate(connection.lastUsedAt) }}
              </p>

              <div class="mt-3 space-y-2">
                <div
                  v-for="permission in connection.permissions"
                  :key="permission.scope"
                  class="flex items-center justify-between gap-3"
                >
                  <div class="min-w-0">
                    <p class="text-sm">
                      {{ permission.label }}
                    </p>
                    <p class="text-xs text-gray-500 dark:text-gray-400">
                      <template v-if="!permission.enabled">
                        Switched off: refused even if it asks again
                      </template>
                      <template v-else-if="permission.granted">
                        Allowed
                      </template>
                      <template v-else>
                        Not asked for yet: you decide when it first needs it
                      </template>
                    </p>
                  </div>
                  <USwitch
                    :model-value="permission.enabled"
                    :loading="switching === `${connection.id}/${permission.scope}`"
                    :aria-label="`${permission.label} for ${aiClientLabel(connection)}`"
                    @update:model-value="(v: boolean) => switchPermission(connection, permission, v)"
                  />
                </div>
              </div>
            </div>
            <!-- Own row on phones, so a long client name never runs under the buttons. -->
            <div class="flex gap-2 shrink-0 w-full sm:w-auto justify-end">
              <UButton
                v-if="connection.status === 'PENDING'"
                size="sm"
                icon="i-lucide-check"
                :loading="busyId === connection.id"
                @click="changeStatus(connection, 'ACTIVE')"
              >
                Confirm
              </UButton>
              <UButton
                v-if="connection.status === 'BLOCKED'"
                size="sm"
                variant="outline"
                icon="i-lucide-rotate-ccw"
                :loading="busyId === connection.id"
                @click="changeStatus(connection, 'ACTIVE')"
              >
                Allow again
              </UButton>
              <UButton
                v-else
                size="sm"
                color="error"
                variant="outline"
                icon="i-lucide-unplug"
                :loading="busyId === connection.id"
                @click="changeStatus(connection, 'BLOCKED')"
              >
                Disconnect
              </UButton>
            </div>
          </li>
        </ul>

        <template v-if="setup" #footer>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            Disconnecting stops an agent at once, even with a stored login. To also remove what you allowed it and its saved sign-in, open
            <ULink :to="setup.accountConsoleUrl" target="_blank" class="underline">your account</ULink>
            → Applications.
          </p>
        </template>
      </UCard>
    </template>

    <UCard v-if="!loading && !loadError">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="text-base font-semibold">
            Activity
          </h2>
          <USelect
            v-model="activityAgent"
            :items="agentOptions"
            size="sm"
            class="w-56"
            aria-label="Show the activity of"
          />
        </div>
      </template>

      <p v-if="activity.length === 0" class="text-sm text-gray-500 dark:text-gray-400">
        {{ loadingActivity ? 'Loading…' : 'Nothing yet. Every request an AI agent makes shows up here, including refused ones.' }}
      </p>

      <ul v-else class="divide-y divide-gray-200 dark:divide-gray-800 -my-2">
        <!-- Phones: time and outcome on the first line, tool and agent below. -->
        <li v-for="item in activity" :key="item.id" class="py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span class="text-xs text-gray-500 dark:text-gray-400 w-36 shrink-0 tabular-nums">{{ timeFormat.format(new Date(item.at)) }}</span>
          <UBadge :color="OUTCOME[item.outcome].color" variant="subtle" size="sm" class="ml-auto sm:ml-0 sm:order-last">
            {{ OUTCOME[item.outcome].label }}{{ item.outcome === 'API_ERROR' && item.status ? ` ${item.status}` : '' }}
          </UBadge>
          <div class="flex items-center gap-3 min-w-0 basis-full sm:basis-0 sm:flex-1">
            <span class="font-mono text-xs truncate">{{ item.tool }}</span>
            <span class="text-xs text-gray-500 dark:text-gray-400 truncate ml-auto">{{ agentName(item) }}</span>
          </div>
        </li>
      </ul>

      <template #footer>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-xs text-gray-500 dark:text-gray-400">
            Only which tool ran and how it ended, never what was sent or returned. Kept for 90 days.
          </p>
          <UButton
            v-if="activityCursor"
            size="sm"
            variant="outline"
            :loading="loadingMore"
            @click="loadMoreActivity"
          >
            Load more
          </UButton>
        </div>
      </template>
    </UCard>

    <UModal v-model:open="confirmAllOpen" title="Disconnect every AI agent?">
      <template #body>
        <p class="text-sm">
          Every connected agent stops working at once. You can allow each one again here later; new agents need your confirmation anyway.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton variant="ghost" @click="confirmAllOpen = false">
            Cancel
          </UButton>
          <UButton color="error" icon="i-lucide-unplug" :loading="disconnectingAll" @click="disconnectEverything">
            Disconnect all
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
