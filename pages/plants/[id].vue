<script setup lang="ts">
import type { Reading, WateringEvent } from '~/composables/usePlants'

const route = useRoute()
const plantId = route.params.id as string

const { plants, rooms, fetchPlants, fetchRooms, updatePlant, fetchReadings, fetchWateringEvents } = usePlants()
const { devices, fetchDevices } = useDevices()
const toast = useToast()
const router = useRouter()

const plant = computed(() => plants.value.find(p => p.id === plantId))

// ── Readings + watering history ───────────────────────────────────────────────

const readings = ref<Reading[]>([])
const wateringEvents = ref<WateringEvent[]>([])
const historyLoading = ref(false)
const latestReading = ref<Reading | null>(null)
const refreshing = ref(false)

async function refresh() {
  refreshing.value = true
  try {
    await Promise.all([fetchPlants(), loadCurrentStatus(), loadHistory()])
  } finally {
    refreshing.value = false
  }
}

async function loadCurrentStatus() {
  const to = new Date().toISOString()
  const from = new Date(Date.now() - 7 * 86_400_000).toISOString()
  const page = await fetchReadings(plantId, { from, to, limit: 500 })
  latestReading.value = page.data.length ? page.data[page.data.length - 1] : null
}

type ChartPeriod = 'day' | 'week' | 'month' | 'year' | 'custom'
const chartPeriod = ref<ChartPeriod>('day')

function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const customFrom = ref(todayStr())
const customTo = ref(todayStr())

function periodBounds(): { from: string; to: string } {
  const now = new Date()
  let from: Date
  let to: Date

  if (chartPeriod.value === 'day') {
    from = new Date(now); from.setHours(0, 0, 0, 0)
    to = new Date(now); to.setHours(23, 59, 59, 999)
  }
  else if (chartPeriod.value === 'week') {
    from = new Date(now); from.setHours(0, 0, 0, 0)
    const day = from.getDay()
    from.setDate(from.getDate() - (day === 0 ? 6 : day - 1))
    to = new Date(from); to.setDate(from.getDate() + 6); to.setHours(23, 59, 59, 999)
  }
  else if (chartPeriod.value === 'month') {
    from = new Date(now); from.setDate(1); from.setHours(0, 0, 0, 0)
    to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
  }
  else if (chartPeriod.value === 'year') {
    from = new Date(now); from.setMonth(0, 1); from.setHours(0, 0, 0, 0)
    to = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999)
  }
  else {
    from = new Date(`${customFrom.value}T00:00:00`)
    to = new Date(`${customTo.value}T23:59:59.999`)
  }

  return { from: from.toISOString(), to: to.toISOString() }
}

async function loadHistory() {
  if (!plant.value) return
  historyLoading.value = true

  const { from, to } = periodBounds()
  nowMs.value = new Date(to).getTime()
  readings.value = []

  try {
    let cursor: string | undefined
    do {
      const page = await fetchReadings(plantId, { from, to, limit: 500, cursor })
      readings.value = [...readings.value, ...page.data]
      cursor = page.nextCursor ?? undefined
    } while (cursor)

    wateringEvents.value = await fetchWateringEvents(plantId)
  }
  finally {
    historyLoading.value = false
  }
}

watch(chartPeriod, () => loadHistory())
watch([customFrom, customTo], () => { if (chartPeriod.value === 'custom') loadHistory() })

let refreshTimer: ReturnType<typeof setInterval>

onMounted(async () => {
  await Promise.all([fetchPlants(), fetchRooms(), fetchDevices()])
  if (!plant.value) {
    router.push('/plants')
    return
  }
  await Promise.all([loadCurrentStatus(), loadHistory()])
  refreshTimer = setInterval(() => { if (!refreshing.value) refresh() }, 120_000)
})

onUnmounted(() => clearInterval(refreshTimer))

// ── Edit form ─────────────────────────────────────────────────────────────────

const editName = ref('')
const editSpecies = ref('')
const editRoomId = ref<string | null>(null)
const editDeviceId = ref<string | null>(null)
const editThreshold = ref(30)
const saving = ref(false)

watch(plant, (p) => {
  if (p) {
    editName.value = p.name
    editSpecies.value = p.species ?? ''
    editRoomId.value = p.roomId
    editDeviceId.value = p.deviceId
    editThreshold.value = p.wateringThreshold
  }
}, { immediate: true })

const isDirty = computed(() => {
  const p = plant.value
  if (!p) return false
  return (
    editName.value.trim() !== p.name
    || (editSpecies.value.trim() || null) !== p.species
    || editRoomId.value !== p.roomId
    || editDeviceId.value !== p.deviceId
    || editThreshold.value !== p.wateringThreshold
  )
})

const roomOptions = computed(() => [
  { label: 'No room', value: null as string | null },
  ...rooms.value.map(r => ({ label: r.name, value: r.id as string | null })),
])

const deviceOptions = computed(() => {
  const usedIds = new Set(
    plants.value
      .filter(p => p.id !== plantId)
      .map(p => p.deviceId)
      .filter(Boolean),
  )
  return [
    { label: 'No device', value: null as string | null },
    ...devices.value
      .filter(d => d.paired && !usedIds.has(d.id))
      .map(d => ({ label: d.name, value: d.id as string | null })),
  ]
})

async function save() {
  if (!plant.value) return
  saving.value = true
  try {
    await updatePlant(plantId, {
      name: editName.value.trim(),
      species: editSpecies.value.trim() || null,
      roomId: editRoomId.value,
      deviceId: editDeviceId.value,
      wateringThreshold: editThreshold.value,
    })
    await fetchPlants()
    toast.add({ title: 'Saved', color: 'success' })
  } catch (err: unknown) {
    toast.add({ title: 'Failed to save', description: String(err), color: 'error' })
  } finally {
    saving.value = false
  }
}

// ── Photo upload ──────────────────────────────────────────────────────────────

const photoInput = ref<HTMLInputElement | null>(null)
const uploadingPhoto = ref(false)

async function uploadPhoto(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file || !plant.value) return
  uploadingPhoto.value = true
  try {
    const folderId = await ensureFolderPath(['nexus', 'plants'])
    const qs = new URLSearchParams({ filename: file.name, folderId })
    const res = await fetch(`/api/files/uploads?${qs}`, {
      method: 'POST',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'Content-Length': String(file.size),
      },
      body: file,
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({})) as { message?: string }
      throw new Error(body.message ?? `Upload failed with status ${res.status}`)
    }
    const uploaded = await res.json() as { id: string }
    await updatePlant(plantId, { photoFileId: uploaded.id })
    await fetchPlants()
    toast.add({ title: 'Photo updated', color: 'success' })
  }
  catch (err: unknown) {
    toast.add({ title: 'Upload failed', description: String(err), color: 'error' })
  }
  finally {
    uploadingPhoto.value = false
    if (photoInput.value) photoInput.value.value = ''
  }
}

async function removePhoto() {
  if (!plant.value) return
  try {
    await updatePlant(plantId, { photoFileId: null })
    await fetchPlants()
    toast.add({ title: 'Photo removed', color: 'success' })
  } catch (err: unknown) {
    toast.add({ title: 'Failed to remove photo', description: String(err), color: 'error' })
  }
}

// ── Humidity chart ────────────────────────────────────────────────────────────

const chartWidth = 600
const chartHeight = 160
const chartPad = { top: 12, right: 12, bottom: 28, left: 36 }
const chartW = chartWidth - chartPad.left - chartPad.right
const chartH = chartHeight - chartPad.top - chartPad.bottom

const nowMs = ref(Date.now())
const startMs = computed(() => {
  const now = new Date(nowMs.value)
  if (chartPeriod.value === 'day') {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    return d.getTime()
  }
  if (chartPeriod.value === 'week') {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    const day = d.getDay()
    d.setDate(d.getDate() - (day === 0 ? 6 : day - 1)) // back to Monday
    return d.getTime()
  }
  if (chartPeriod.value === 'month') {
    const d = new Date(now)
    d.setDate(1)
    d.setHours(0, 0, 0, 0)
    return d.getTime()
  }
  if (chartPeriod.value === 'custom') {
    return new Date(`${customFrom.value}T00:00:00`).getTime()
  }
  // year
  const d = new Date(now)
  d.setMonth(0, 1)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
})

function timeToX(t: number): number {
  return chartPad.left + ((t - startMs.value) / (nowMs.value - startMs.value)) * chartW
}

const yMin = computed(() => {
  const hs = visibleReadings.value.map(r => r.humidity)
  if (!hs.length) return 0
  return Math.max(0, Math.floor((Math.min(...hs) - 10) / 10) * 10)
})
const yMax = computed(() => {
  const hs = visibleReadings.value.map(r => r.humidity)
  if (!hs.length) return 100
  return Math.min(100, Math.ceil((Math.max(...hs) + 10) / 10) * 10)
})

function humToY(h: number): number {
  return chartPad.top + chartH - ((h - yMin.value) / (yMax.value - yMin.value)) * chartH
}

const visibleReadings = computed(() =>
  [...readings.value].reverse().filter((r) => {
    const t = new Date(r.recordedAt).getTime()
    return t >= startMs.value && t <= nowMs.value
  }),
)

const humidityArea = computed(() => {
  const pts = visibleReadings.value
  if (pts.length < 2) return ''
  const baseline = chartPad.top + chartH
  const line = pts.map((r, i) => {
    const x = timeToX(new Date(r.recordedAt).getTime())
    const y = humToY(r.humidity)
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
  const lastX = timeToX(new Date(pts[pts.length - 1].recordedAt).getTime()).toFixed(1)
  const firstX = timeToX(new Date(pts[0].recordedAt).getTime()).toFixed(1)
  return `${line} L${lastX},${baseline} L${firstX},${baseline} Z`
})

const humidityPath = computed(() => {
  const pts = visibleReadings.value
  if (pts.length < 2) return ''
  return pts.map((r, i) => {
    const x = timeToX(new Date(r.recordedAt).getTime())
    const y = humToY(r.humidity)
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
})

const thresholdY = computed(() =>
  plant.value ? humToY(plant.value.wateringThreshold) : null,
)

const wateringMarkers = computed(() =>
  wateringEvents.value
    .filter((e) => {
      const t = new Date(e.wateredAt).getTime()
      return t >= startMs.value && t <= nowMs.value
    })
    .map(e => ({
      x: +timeToX(new Date(e.wateredAt).getTime()).toFixed(1),
      event: e,
    })),
)

const yGridLines = computed(() => {
  const ticks: { y: number; label: string }[] = []
  for (let h = yMin.value; h <= yMax.value; h += 10) {
    ticks.push({ y: humToY(h), label: `${h}%` })
  }
  return ticks
})

const xTicks = computed(() => {
  const start = startMs.value
  const now = nowMs.value
  const ticks: { x: number; label: string }[] = []

  if (chartPeriod.value === 'day') {
    const d = new Date(start)
    d.setMinutes(0, 0, 0)
    d.setHours(d.getHours() + 1)
    while (d.getTime() <= now) {
      if (d.getHours() % 4 === 0)
        ticks.push({ x: +timeToX(d.getTime()).toFixed(1), label: d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }) })
      d.setHours(d.getHours() + 1)
    }
  }
  else if (chartPeriod.value === 'week') {
    const d = new Date(start)
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() + 1)
    while (d.getTime() <= now) {
      ticks.push({ x: +timeToX(d.getTime()).toFixed(1), label: d.toLocaleDateString(undefined, { weekday: 'short' }) })
      d.setDate(d.getDate() + 1)
    }
  }
  else if (chartPeriod.value === 'month') {
    const d = new Date(start)
    d.setHours(0, 0, 0, 0)
    const rem = d.getDate() % 5
    d.setDate(d.getDate() + (rem === 0 ? 5 : 5 - rem))
    while (d.getTime() <= now) {
      ticks.push({ x: +timeToX(d.getTime()).toFixed(1), label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) })
      d.setDate(d.getDate() + 5)
    }
  }
  else if (chartPeriod.value === 'custom') {
    const spanDays = (now - start) / 86_400_000
    if (spanDays <= 1) {
      const d = new Date(start)
      d.setMinutes(0, 0, 0)
      d.setHours(d.getHours() + 1)
      while (d.getTime() <= now) {
        if (d.getHours() % 4 === 0)
          ticks.push({ x: +timeToX(d.getTime()).toFixed(1), label: d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }) })
        d.setHours(d.getHours() + 1)
      }
    }
    else if (spanDays <= 14) {
      const d = new Date(start)
      d.setHours(0, 0, 0, 0)
      d.setDate(d.getDate() + 1)
      while (d.getTime() <= now) {
        ticks.push({ x: +timeToX(d.getTime()).toFixed(1), label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) })
        d.setDate(d.getDate() + 1)
      }
    }
    else if (spanDays <= 90) {
      const d = new Date(start)
      d.setHours(0, 0, 0, 0)
      const rem = d.getDate() % 5
      d.setDate(d.getDate() + (rem === 0 ? 5 : 5 - rem))
      while (d.getTime() <= now) {
        ticks.push({ x: +timeToX(d.getTime()).toFixed(1), label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) })
        d.setDate(d.getDate() + 5)
      }
    }
    else {
      const d = new Date(start)
      d.setDate(1)
      d.setHours(0, 0, 0, 0)
      d.setMonth(d.getMonth() + 1)
      while (d.getTime() <= now) {
        ticks.push({ x: +timeToX(d.getTime()).toFixed(1), label: d.toLocaleDateString(undefined, { month: 'short' }) })
        d.setMonth(d.getMonth() + 1)
      }
    }
  }
  else {
    const d = new Date(start)
    d.setDate(1)
    d.setHours(0, 0, 0, 0)
    d.setMonth(d.getMonth() + 1)
    while (d.getTime() <= now) {
      ticks.push({ x: +timeToX(d.getTime()).toFixed(1), label: d.toLocaleDateString(undefined, { month: 'short' }) })
      d.setMonth(d.getMonth() + 1)
    }
  }
  return ticks
})

// Tooltip
const svgEl = ref<SVGSVGElement | null>(null)
const tooltip = ref<{ x: number; y: number; lines: string[] } | null>(null)

function onChartMouseMove(e: MouseEvent) {
  const svg = svgEl.value
  if (!svg) return
  const rect = svg.getBoundingClientRect()
  const svgX = ((e.clientX - rect.left) / rect.width) * chartWidth
  const svgY = ((e.clientY - rect.top) / rect.height) * chartHeight

  if (svgX < chartPad.left || svgX > chartWidth - chartPad.right
    || svgY < chartPad.top || svgY > chartHeight - chartPad.bottom) {
    tooltip.value = null
    return
  }

  // Nearest watering marker within 8 SVG units
  const nearestW = [...wateringMarkers.value].sort((a, b) => Math.abs(a.x - svgX) - Math.abs(b.x - svgX))[0]
  if (nearestW && Math.abs(nearestW.x - svgX) < 8) {
    const lines = [`Watered: ${formatDate(nearestW.event.wateredAt)}`]
    if (nearestW.event.humidityBefore !== null && nearestW.event.humidityAfter !== null)
      lines.push(`${nearestW.event.humidityBefore.toFixed(0)}% → ${nearestW.event.humidityAfter.toFixed(0)}%`)
    tooltip.value = { x: svgX, y: svgY, lines }
    return
  }

  // Nearest reading within 20 SVG units
  const nearestR = [...visibleReadings.value]
    .map(r => ({ r, x: timeToX(new Date(r.recordedAt).getTime()) }))
    .sort((a, b) => Math.abs(a.x - svgX) - Math.abs(b.x - svgX))[0]
  if (nearestR && Math.abs(nearestR.x - svgX) < 20) {
    const lines = [formatDate(nearestR.r.recordedAt), `Humidity: ${nearestR.r.humidity.toFixed(1)}%`]
    if (nearestR.r.temperature !== null) lines.push(`Temp: ${nearestR.r.temperature.toFixed(1)}°C`)
    tooltip.value = { x: svgX, y: svgY, lines }
    return
  }

  tooltip.value = null
}

function onChartMouseLeave() {
  tooltip.value = null
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
}


</script>

<template>
  <div v-if="plant">
    <!-- Back link + refresh -->
    <div class="mb-4 flex items-center justify-between">
      <UButton variant="ghost" size="sm" icon="i-lucide-arrow-left" to="/plants">
        Plants
      </UButton>
      <UButton variant="ghost" size="sm" icon="i-lucide-refresh-cw" :loading="refreshing" @click="refresh" />
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Left: photo + edit form -->
      <div class="space-y-4">
        <!-- Photo -->
        <UCard>
          <div class="flex flex-col items-center gap-3">
            <div class="w-32 h-32 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
              <img v-if="plant.photoUrl" :src="plant.photoUrl" :alt="plant.name" class="w-full h-full object-cover">
              <UIcon v-else name="i-lucide-leaf" class="w-10 h-10 text-gray-400" />
            </div>
            <div class="flex gap-2">
              <UButton
                size="xs"
                variant="outline"
                icon="i-lucide-upload"
                :loading="uploadingPhoto"
                @click="photoInput?.click()"
              >
                {{ plant.photoUrl ? 'Change' : 'Upload' }}
              </UButton>
              <UButton
                v-if="plant.photoUrl"
                size="xs"
                variant="ghost"
                color="error"
                icon="i-lucide-trash-2"
                @click="removePhoto"
              />
            </div>
            <input ref="photoInput" type="file" accept="image/*" class="hidden" @change="uploadPhoto">
          </div>
        </UCard>

        <!-- Edit form -->
        <UCard>
          <template #header>
            <p class="text-sm font-semibold">
              Details
            </p>
          </template>
          <div class="space-y-3">
            <UFormField label="Name">
              <UInput v-model="editName" class="w-full" />
            </UFormField>
            <UFormField label="Species">
              <UInput v-model="editSpecies" placeholder="Optional" class="w-full" />
            </UFormField>
            <UFormField label="Room">
              <USelect v-model="editRoomId" :items="roomOptions" class="w-full" />
            </UFormField>
            <UFormField label="Device">
              <USelect v-model="editDeviceId" :items="deviceOptions" class="w-full" />
            </UFormField>
            <UFormField label="Watering threshold (%)">
              <UInput v-model.number="editThreshold" type="number" :min="0" :max="100" class="w-full" />
            </UFormField>
          </div>
          <template #footer>
            <div class="flex justify-end">
              <UButton :loading="saving" :disabled="!isDirty" @click="save">
                Save
              </UButton>
            </div>
          </template>
        </UCard>
      </div>

      <!-- Right: readings + history -->
      <div class="lg:col-span-2 space-y-4">
        <!-- Current status -->
        <UCard>
          <template #header>
            <p class="text-sm font-semibold">
              Current Status
            </p>
          </template>
          <div v-if="latestReading" class="flex gap-6">
            <div>
              <p class="text-xs text-gray-500 mb-0.5">
                Humidity
              </p>
              <p
                class="text-2xl font-bold"
                :class="latestReading.humidity >= plant.wateringThreshold
                  ? 'text-green-500'
                  : latestReading.humidity >= plant.wateringThreshold - 10
                    ? 'text-yellow-500'
                    : 'text-red-500'"
              >
                {{ latestReading.humidity.toFixed(1) }}%
              </p>
            </div>
            <div v-if="latestReading.temperature !== null">
              <p class="text-xs text-gray-500 mb-0.5">
                Temperature
              </p>
              <p class="text-2xl font-bold text-gray-700 dark:text-gray-200">
                {{ latestReading.temperature.toFixed(1) }}°C
              </p>
            </div>
            <div>
              <p class="text-xs text-gray-500 mb-0.5">
                Last reading
              </p>
              <p class="text-sm text-gray-600 dark:text-gray-400 mt-1">
                {{ formatDate(latestReading.recordedAt) }}
              </p>
            </div>
          </div>
          <p v-else class="text-sm text-gray-400">
            No readings yet.
            <template v-if="!plant.deviceId">
              Assign a device to start receiving data.
            </template>
          </p>
        </UCard>

        <!-- Humidity chart -->
        <UCard>
          <template #header>
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <p class="text-sm font-semibold">
                Humidity History
              </p>
              <div class="flex gap-1 items-center flex-wrap">
                <UButton
                  v-for="p in (['day', 'week', 'month', 'year'] as const)"
                  :key="p"
                  size="xs"
                  :variant="chartPeriod === p ? 'solid' : 'ghost'"
                  @click="chartPeriod = p"
                >
                  {{ { day: '1D', week: '1W', month: '1M', year: '1Y' }[p] }}
                </UButton>
                <UButton
                  size="xs"
                  :variant="chartPeriod === 'custom' ? 'solid' : 'ghost'"
                  @click="chartPeriod = 'custom'"
                >
                  Custom
                </UButton>
              </div>
            </div>
            <div v-if="chartPeriod === 'custom'" class="flex gap-2 items-center mt-2 flex-wrap">
              <UInput
                v-model="customFrom"
                type="date"
                size="xs"
                :max="customTo"
              />
              <span class="text-xs text-gray-500">to</span>
              <UInput
                v-model="customTo"
                type="date"
                size="xs"
                :min="customFrom"
                :max="todayStr()"
              />
            </div>
          </template>
          <div class="overflow-x-auto">
            <div class="relative">
              <svg
                ref="svgEl"
                :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
                class="w-full cursor-crosshair"
                style="min-width:300px"
                @mousemove="onChartMouseMove"
                @mouseleave="onChartMouseLeave"
              >
                <!-- Y grid lines -->
                <g v-for="gl in yGridLines" :key="gl.label">
                  <line
                    :x1="chartPad.left"
                    :y1="gl.y"
                    :x2="chartWidth - chartPad.right"
                    :y2="gl.y"
                    stroke="currentColor"
                    stroke-width="0.5"
                    class="text-gray-200 dark:text-gray-700"
                  />
                  <text :x="chartPad.left - 4" :y="gl.y + 3" text-anchor="end" font-size="8" class="fill-gray-400">
                    {{ gl.label }}
                  </text>
                </g>

                <!-- X axis ticks -->
                <g v-for="tick in xTicks" :key="tick.label + tick.x">
                  <line
                    :x1="tick.x"
                    :y1="chartHeight - chartPad.bottom"
                    :x2="tick.x"
                    :y2="chartHeight - chartPad.bottom + 3"
                    stroke="currentColor"
                    stroke-width="1"
                    class="text-gray-300 dark:text-gray-600"
                  />
                  <text
                    :x="tick.x"
                    :y="chartHeight - chartPad.bottom + 11"
                    text-anchor="middle"
                    font-size="8"
                    class="fill-gray-400"
                  >
                    {{ tick.label }}
                  </text>
                </g>

                <!-- Watering event markers -->
                <g v-for="marker in wateringMarkers" :key="marker.event.id">
                  <title>Watered: {{ formatDate(marker.event.wateredAt) }}{{ marker.event.humidityBefore !== null && marker.event.humidityAfter !== null ? ` (${marker.event.humidityBefore.toFixed(0)}% → ${marker.event.humidityAfter.toFixed(0)}%)` : '' }}</title>
                  <line
                    :x1="marker.x"
                    :y1="chartPad.top"
                    :x2="marker.x"
                    :y2="chartHeight - chartPad.bottom"
                    stroke="#60a5fa"
                    stroke-width="1.5"
                    stroke-dasharray="3 2"
                  />
                </g>

                <!-- Threshold line -->
                <g v-if="thresholdY !== null">
                  <title>Watering threshold: {{ plant?.wateringThreshold }}%</title>
                  <line
                    :x1="chartPad.left"
                    :y1="thresholdY"
                    :x2="chartWidth - chartPad.right"
                    :y2="thresholdY"
                    stroke="#f59e0b"
                    stroke-width="1"
                    stroke-dasharray="4 3"
                    opacity="0.8"
                  />
                </g>

                <!-- Humidity area fill -->
                <path
                  v-if="humidityArea"
                  :d="humidityArea"
                  fill="currentColor"
                  opacity="0.15"
                  class="text-primary-500"
                />

                <!-- Humidity line -->
                <path
                  v-if="humidityPath"
                  :d="humidityPath"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  class="text-primary-500"
                />

                <!-- Reading dots -->
                <circle
                  v-for="r in visibleReadings"
                  :key="r.id"
                  :cx="timeToX(new Date(r.recordedAt).getTime()).toFixed(1)"
                  :cy="humToY(r.humidity).toFixed(1)"
                  r="3"
                  fill="currentColor"
                  class="text-primary-500"
                />

                <!-- No data -->
                <text
                  v-if="visibleReadings.length === 0 && wateringMarkers.length === 0 && !historyLoading"
                  :x="chartWidth / 2"
                  :y="chartHeight / 2 + 4"
                  text-anchor="middle"
                  font-size="11"
                  class="fill-gray-400"
                >
                  No data for this period
                </text>
              </svg>

              <!-- Hover tooltip -->
              <div
                v-if="tooltip"
                class="absolute pointer-events-none z-10 bg-gray-900/90 text-white text-xs rounded px-2 py-1.5 shadow-lg whitespace-nowrap"
                :style="{
                  left: `${(tooltip.x / chartWidth) * 100}%`,
                  top: `${(tooltip.y / chartHeight) * 100}%`,
                  transform: 'translate(-50%, calc(-100% - 6px))',
                }"
              >
                <p v-for="(line, i) in tooltip.lines" :key="i">
                  {{ line }}
                </p>
              </div>
            </div>

            <!-- Legend -->
            <div class="flex items-center gap-5 mt-2 pl-9 text-xs text-gray-400">
              <span v-if="wateringMarkers.length > 0" class="flex items-center gap-1.5">
                <svg width="16" height="10"><line x1="0" y1="5" x2="16" y2="5" stroke="#60a5fa" stroke-width="1.5" stroke-dasharray="3 2" /></svg>
                Watering
              </span>
              <span class="flex items-center gap-1.5">
                <svg width="16" height="10"><line x1="0" y1="5" x2="16" y2="5" stroke="#f59e0b" stroke-width="1" stroke-dasharray="4 3" /></svg>
                Threshold ({{ plant?.wateringThreshold }}%)
              </span>
              <span v-if="humidityPath" class="flex items-center gap-1.5">
                <svg width="16" height="10"><line x1="0" y1="5" x2="16" y2="5" stroke="currentColor" stroke-width="2" class="text-primary-500" /></svg>
                Humidity
              </span>
            </div>
          </div>
        </UCard>
      </div>
    </div>
  </div>
</template>
