<script setup lang="ts">
import type { AiApproval, ApprovalStatus } from '~/composables/useConnectedAi'

// The page an AI approval link opens (notification, banner, or the agent's own
// link). It shows the real item, read with the user's session, next to what
// the AI asked for, and decides nothing on its own: only the buttons do.
const route = useRoute()
const toast = useToast()
const api = useConnectedAi()
const { user } = useAuth()
const { subscribe } = useRealtime()

const id = computed(() => String(route.params.id))
const approval = ref<AiApproval | null>(null)
const item = ref<Record<string, unknown> | null>(null)
const itemState = ref<'loading' | 'ok' | 'gone' | 'error'>('loading')
const loadError = ref<string | null>(null)
const deciding = ref<'APPROVED' | 'DENIED' | null>(null)
const now = ref(Date.now())

/** A few known tools get a sentence; any other shows its name. */
const ACTIONS: Record<string, string> = {
  'todos.delete': 'delete this todo',
}
const action = computed(() =>
  approval.value ? (ACTIONS[approval.value.tool] ?? `run ${approval.value.tool} on this item`) : '',
)

async function load() {
  try {
    approval.value = await api.fetchApproval(id.value)
    loadError.value = null
  }
  catch (err) {
    loadError.value = (err as { statusCode?: number }).statusCode === 404
      ? 'This approval does not exist, or it is not yours.'
      : extractMessage(err)
    return
  }
  if (itemState.value === 'loading' || itemState.value === 'error') await loadItem()
}

async function loadItem() {
  if (!approval.value) return
  try {
    item.value = await $fetch<Record<string, unknown>>(approval.value.preview.url)
    itemState.value = 'ok'
  }
  catch (err) {
    itemState.value = (err as { statusCode?: number }).statusCode === 404 ? 'gone' : 'error'
  }
}

let timer: ReturnType<typeof setInterval> | undefined
let unsubscribe: (() => void) | undefined
onMounted(() => {
  void load()
  timer = setInterval(() => (now.value = Date.now()), 1000)
  if (user.value?.idp_id) unsubscribe = subscribe(approvalsTopic(user.value.idp_id), () => void load())
})
onUnmounted(() => {
  clearInterval(timer)
  unsubscribe?.()
})

const secondsLeft = computed(() =>
  approval.value ? Math.max(0, Math.floor((Date.parse(approval.value.expiresAt) - now.value) / 1000)) : 0,
)
const countdown = computed(() =>
  `${Math.floor(secondsLeft.value / 60)}:${String(secondsLeft.value % 60).padStart(2, '0')}`,
)
const status = computed<ApprovalStatus | null>(() => {
  const a = approval.value
  if (!a) return null
  if (a.status === 'PENDING' && secondsLeft.value === 0) return 'EXPIRED'
  return a.status
})

async function decide(decision: 'APPROVED' | 'DENIED') {
  deciding.value = decision
  try {
    approval.value = await api.decideApproval(id.value, decision)
  }
  catch (err) {
    toast.add({ title: 'Could not save your decision', description: extractMessage(err), color: 'error' })
    await load()
  }
  finally {
    deciding.value = null
  }
}

const OUTCOME: Record<Exclude<ApprovalStatus, 'PENDING'>, { title: string, text: string, color: 'success' | 'neutral' | 'warning', icon: string }> = {
  APPROVED: { title: 'Approved', text: 'The agent may do it now: it has 5 minutes to ask again.', color: 'success', icon: 'i-lucide-check' },
  USED: { title: 'Done', text: 'You approved it and the agent carried it out.', color: 'success', icon: 'i-lucide-check-check' },
  DENIED: { title: 'Denied', text: 'Nothing happened. The agent was told you said no.', color: 'neutral', icon: 'i-lucide-x' },
  EXPIRED: { title: 'Expired', text: 'Nobody decided in time, so nothing happened.', color: 'warning', icon: 'i-lucide-clock' },
  CANCELLED: { title: 'Cancelled', text: 'The agent was disconnected, so nothing happened.', color: 'neutral', icon: 'i-lucide-unplug' },
}

function label(field: string): string {
  return field.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase())
}
function show(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return new Date(value).toLocaleDateString()
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}
</script>

<template>
  <div class="max-w-xl mx-auto space-y-6">
    <div>
      <NuxtLink to="/ai" class="text-sm text-gray-500 dark:text-gray-400 hover:underline">
        ← Connected AI
      </NuxtLink>
      <h1 class="text-2xl font-bold mt-2">
        An AI agent asks for your OK
      </h1>
    </div>

    <UAlert v-if="loadError" color="error" variant="subtle" icon="i-lucide-circle-alert" :title="loadError" />

    <template v-else-if="approval">
      <UCard>
        <div class="space-y-5">
          <div class="flex items-start gap-3">
            <UIcon name="i-lucide-bot" class="w-6 h-6 shrink-0 text-gray-400" />
            <div class="min-w-0">
              <p>
                <span class="font-semibold">{{ aiClientLabel(approval) }}</span>
                wants to <span class="font-semibold">{{ action }}</span>.
              </p>
              <p class="text-xs text-gray-500 dark:text-gray-400 truncate" :title="approval.clientId">
                {{ approval.clientId }}
              </p>
            </div>
          </div>

          <div class="rounded-lg border border-gray-200 dark:border-gray-800 p-4">
            <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
              {{ status === 'PENDING' ? 'The item, as it is now' : 'The item' }}
            </p>
            <p v-if="itemState === 'loading'" class="text-sm text-gray-500">
              Loading…
            </p>
            <p v-else-if="itemState === 'gone'" class="text-sm">
              This item doesn't exist anymore.
            </p>
            <p v-else-if="itemState === 'error'" class="text-sm text-red-600 dark:text-red-400">
              The item could not be loaded. Approve only if you know what it is.
            </p>
            <template v-else-if="item">
              <p class="text-lg font-semibold break-words">
                {{ show(item[approval.preview.title]) }}
              </p>
              <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <template v-for="field in approval.preview.details" :key="field">
                  <dt class="text-gray-500 dark:text-gray-400">
                    {{ label(field) }}
                  </dt>
                  <dd>{{ show(item[field]) }}</dd>
                </template>
              </dl>
            </template>
          </div>

          <div>
            <p class="text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-2">
              Requested by the AI
            </p>
            <pre class="text-xs whitespace-pre-wrap break-all rounded-md bg-gray-100 dark:bg-gray-800 p-3">{{ approval.tool }} {{ JSON.stringify(approval.args, null, 2) }}</pre>
          </div>
        </div>

        <template #footer>
          <div v-if="status === 'PENDING'" class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-sm text-gray-500 dark:text-gray-400 tabular-nums">
              Expires in {{ countdown }}
            </p>
            <div class="flex gap-2">
              <UButton
                variant="outline"
                icon="i-lucide-x"
                :loading="deciding === 'DENIED'"
                :disabled="deciding !== null"
                @click="decide('DENIED')"
              >
                Deny
              </UButton>
              <UButton
                color="error"
                icon="i-lucide-check"
                :loading="deciding === 'APPROVED'"
                :disabled="deciding !== null"
                @click="decide('APPROVED')"
              >
                Approve
              </UButton>
            </div>
          </div>
          <UAlert
            v-else-if="status"
            :color="OUTCOME[status].color"
            variant="subtle"
            :icon="OUTCOME[status].icon"
            :title="OUTCOME[status].title"
            :description="OUTCOME[status].text"
          />
        </template>
      </UCard>
    </template>
  </div>
</template>
