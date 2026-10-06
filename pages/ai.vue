<script setup lang="ts">
import type { AiConnection, ConnectSetup, RiskAcknowledgment } from '~/composables/useConnectedAi'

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

async function load() {
  loadError.value = null
  try {
    const [s, n, c] = await Promise.all([
      api.fetchSetup(),
      api.fetchAcknowledgment(),
      api.fetchConnections(),
    ])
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
