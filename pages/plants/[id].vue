<script setup lang="ts">
import type { ApexOptions } from 'apexcharts'
import type { Reading, WateringEvent } from '~/composables/usePlants'

const route = useRoute()
const plantId = route.params.id as string

const { plants, rooms, fetchPlants, fetchRooms, updatePlant, fetchReadings, fetchWateringEvents } = usePlants()
const { devices, fetchDevices } = useDevices()
const toast = useToast()
const router = useRouter()
const colorMode = useColorMode()

const plant = computed(() => plants.value.find(p => p.id === plantId))

// ── Readings + watering history ───────────────────────────────────────────────

const readings = ref<Reading[]>([])
const wateringEvents = ref<WateringEvent[]>([])
const historyLoading = ref(false)
const latestReading = ref<Reading | null>(null)
const refreshing = ref(false)
const lastRefreshedAt = ref<Date>(new Date())

const lastRefreshedLabel = computed(() => {
  const diff = Math.floor((Date.now() - lastRefreshedAt.value.getTime()) / 1000)
  if (diff < 60) return 'just now'
  const m = Math.floor(diff / 60)
  return `${m}m ago`
})

async function refresh() {
  refreshing.value = true
  try {
    await Promise.all([fetchPlants(), loadCurrentStatus(), loadHistory()])
    lastRefreshedAt.value = new Date()
  }
  finally {
    refreshing.value = false
  }
}

async function loadCurrentStatus() {
  const to = new Date().toISOString()
  const from = new Date(Date.now() - 3 * 86_400_000).toISOString()
  const page = await fetchReadings(plantId, { from, to, limit: 500 })
  if (page.data.length) latestReading.value = page.data[page.data.length - 1]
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

const periodStartMs = ref(Date.now() - 86_400_000)
const periodEndMs = ref(Date.now())

async function loadHistory() {
  if (!plant.value) return
  historyLoading.value = true
  const { from, to } = periodBounds()
  periodStartMs.value = new Date(from).getTime()
  periodEndMs.value = new Date(to).getTime()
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

let apexInstance: typeof import('apexcharts')['default'] | null = null
let fixingZoomBounds = false
let refreshTimer: ReturnType<typeof setInterval>

onMounted(async () => {
  const { default: Apex } = await import('apexcharts')
  apexInstance = Apex
  await Promise.all([fetchPlants(), fetchRooms(), fetchDevices()])
  if (!plant.value) {
    router.push('/plants')
    return
  }
  await Promise.all([loadCurrentStatus(), loadHistory()])
  lastRefreshedAt.value = new Date()
  refreshTimer = setInterval(() => { if (!refreshing.value) refresh() }, 60_000)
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
  }
  catch (err: unknown) {
    toast.add({ title: 'Failed to save', description: String(err), color: 'error' })
  }
  finally {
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
  }
  catch (err: unknown) {
    toast.add({ title: 'Failed to remove photo', description: String(err), color: 'error' })
  }
}

// ── Chart ─────────────────────────────────────────────────────────────────────

const isDark = computed(() => colorMode.value === 'dark')

const visibleReadings = computed(() =>
  readings.value.filter((r) => {
    const t = new Date(r.recordedAt).getTime()
    return t >= periodStartMs.value && t <= periodEndMs.value
  }),
)

const humiditySeries = computed(() =>
  visibleReadings.value.map(r => [new Date(r.recordedAt).getTime(), r.fields.humidity]),
)

const chartSeries = computed(() => [
  { name: 'Humidity', type: 'area', data: humiditySeries.value },
])

const chartAnnotations = computed(() => ({
  xaxis: wateringEvents.value
    .filter((e) => {
      const t = new Date(e.wateredAt).getTime()
      return t >= periodStartMs.value && t <= periodEndMs.value
    })
    .map(e => ({
      x: new Date(e.wateredAt).getTime(),
      borderColor: '#60a5fa',
      strokeDashArray: 4,
      borderWidth: 1.5,
      label: {
        text: e.humidityBefore != null && e.humidityAfter != null
          ? `${e.humidityBefore.toFixed(0)}%→${e.humidityAfter.toFixed(0)}%`
          : 'Watered',
        position: 'top',
        orientation: 'vertical',
        borderWidth: 0,
        style: {
          background: '#2563eb',
          color: '#fff',
          fontSize: '10px',
          padding: { top: 2, bottom: 2, left: 4, right: 4 },
        },
      },
    })),
  yaxis: plant.value
    ? [{
        y: plant.value.wateringThreshold,
        borderColor: '#f59e0b',
        strokeDashArray: 5,
        borderWidth: 1.5,
        label: {
          text: `Threshold ${plant.value.wateringThreshold}%`,
          position: 'right',
          borderWidth: 0,
          style: {
            background: '#d97706',
            color: '#fff',
            fontSize: '10px',
            padding: { top: 2, bottom: 2, left: 4, right: 4 },
          },
        },
      }]
    : [],
}))

const chartOptions = computed<ApexOptions>(() => {
  const dark = isDark.value
  const gridColor = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
  const labelColor = dark ? '#9ca3af' : '#6b7280'
  const tooltipTheme = dark ? 'dark' : 'light'

  return {
    chart: {
      type: 'line',
      height: 320,
      background: 'transparent',
      fontFamily: 'inherit',
      toolbar: { show: true, tools: { download: false, selection: false, zoomin: true, zoomout: true, pan: true, reset: true, zoom: true } },
      zoom: { enabled: true, type: 'x', autoScaleYaxis: true },
      events: {
        beforeZoom: (_ctx: unknown, { xaxis }: { xaxis: { min: number; max: number } }) => ({
          xaxis: {
            min: Math.max(xaxis.min, periodStartMs.value),
            max: Math.min(xaxis.max, periodEndMs.value),
          },
        }),
        updated: (chartCtx: { w: { globals: { minX: number; maxX: number } } }) => {
          if (fixingZoomBounds || !apexInstance) return
          const { minX, maxX } = chartCtx.w.globals
          if (minX < periodStartMs.value - 1000 || maxX > periodEndMs.value + 1000) {
            fixingZoomBounds = true
            apexInstance.exec('plant-readings', 'zoomX',
              Math.max(minX, periodStartMs.value),
              Math.min(maxX, periodEndMs.value),
            )
            setTimeout(() => { fixingZoomBounds = false }, 100)
          }
        },
      },
      selection: {
        enabled: true,
        type: 'x',
        fill: { color: '#6366f1', opacity: 0.08 },
        stroke: { color: '#6366f1', width: 1, dashArray: 3 },
      },
      animations: {
        enabled: true,
        easing: 'easeout',
        speed: 200,
        animateGradually: { enabled: false },
        dynamicAnimation: { enabled: true, speed: 200 },
      },
    },
    theme: { mode: dark ? 'dark' : 'light' },
    colors: ['#6366f1', '#f97316'],
    stroke: {
      curve: 'smooth',
      width: [2],
    },
    fill: {
      type: ['gradient'],
      gradient: {
        shadeIntensity: 1,
        opacityFrom: 0.3,
        opacityTo: 0.02,
        stops: [0, 90, 100],
      },
    },
    dataLabels: { enabled: false },
    markers: {
      size: 0,
      hover: { size: 5, sizeOffset: 0 },
    },
    xaxis: {
      type: 'datetime',
      min: periodStartMs.value,
      max: periodEndMs.value,
      labels: {
        datetimeUTC: false,
        style: { colors: labelColor, fontSize: '11px' },
        datetimeFormatter: {
          year: 'yyyy',
          month: "MMM 'yy",
          day: 'dd MMM',
          hour: 'HH:mm',
          minute: 'HH:mm',
        },
      },
      axisBorder: { show: false },
      axisTicks: { color: gridColor },
      crosshairs: {
        show: true,
        stroke: { color: '#6366f1', width: 1, dashArray: 3 },
      },
      tooltip: { enabled: false },
    },
    yaxis: {
      min: 0,
      max: 100,
      tickAmount: 5,
      labels: {
        style: { colors: labelColor, fontSize: '11px' },
        formatter: (val: number) => `${val.toFixed(0)}%`,
      },
    },
    grid: {
      borderColor: gridColor,
      strokeDashArray: 4,
      xaxis: { lines: { show: false } },
      yaxis: { lines: { show: true } },
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
    },
    tooltip: {
      shared: true,
      intersect: false,
      theme: tooltipTheme,
      x: { format: 'dd MMM yyyy HH:mm:ss' },
      y: [{ formatter: (val: number) => `${val.toFixed(1)}%` }],
    },
    legend: { show: false },
    annotations: chartAnnotations.value,
    noData: {
      text: historyLoading.value ? 'Loading…' : 'No data for this period',
      align: 'center',
      verticalAlign: 'middle',
      style: { color: labelColor, fontSize: '13px' },
    },
  }
})

// ── Stats ─────────────────────────────────────────────────────────────────────

const stats = computed(() => {
  const humidities = visibleReadings.value.map(r => r.fields.humidity)
  if (!humidities.length) return null

  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length

  const periodEvents = wateringEvents.value.filter((e) => {
    const t = new Date(e.wateredAt).getTime()
    return t >= periodStartMs.value && t <= periodEndMs.value
  })

  return {
    humidity: {
      min: Math.min(...humidities),
      max: Math.max(...humidities),
      avg: avg(humidities),
      count: humidities.length,
    },
    wateringCount: periodEvents.length,
  }
})

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
}

function humidityColor(h: number) {
  if (!plant.value) return 'text-gray-500'
  const t = plant.value.wateringThreshold
  if (h >= t) return 'text-green-500'
  if (h >= t - 10) return 'text-yellow-500'
  return 'text-red-500'
}
</script>

<template>
  <div v-if="plant">
    <!-- Back link + refresh -->
    <div class="mb-4 flex items-center justify-between">
      <UButton variant="ghost" size="sm" icon="i-lucide-arrow-left" to="/plants">
        Plants
      </UButton>
      <div class="flex items-center gap-2">
        <span class="text-xs text-gray-400">Updated {{ lastRefreshedLabel }}</span>
        <UButton variant="ghost" size="sm" icon="i-lucide-refresh-cw" :loading="refreshing" @click="refresh" />
      </div>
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
              <UButton size="xs" variant="outline" icon="i-lucide-upload" :loading="uploadingPhoto" @click="photoInput?.click()">
                {{ plant.photoUrl ? 'Change' : 'Upload' }}
              </UButton>
              <UButton v-if="plant.photoUrl" size="xs" variant="ghost" color="error" icon="i-lucide-trash-2" @click="removePhoto" />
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

      <!-- Right: status + chart -->
      <div class="lg:col-span-2 space-y-4">
        <!-- Current status -->
        <UCard>
          <template #header>
            <p class="text-sm font-semibold">
              Current Status
            </p>
          </template>
          <div v-if="latestReading" class="flex gap-6 flex-wrap">
            <div>
              <p class="text-xs text-gray-500 mb-0.5">
                Humidity
              </p>
              <p class="text-2xl font-bold" :class="humidityColor(latestReading.fields.humidity)">
                {{ latestReading.fields.humidity.toFixed(1) }}%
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
            <div>
              <p class="text-xs text-gray-500 mb-0.5">
                Threshold
              </p>
              <p class="text-sm text-gray-600 dark:text-gray-400 mt-1">
                {{ plant.wateringThreshold }}%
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

        <!-- Chart card -->
        <UCard>
          <template #header>
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <p class="text-sm font-semibold">
                Sensor History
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
                <UButton size="xs" :variant="chartPeriod === 'custom' ? 'solid' : 'ghost'" @click="chartPeriod = 'custom'">
                  Custom
                </UButton>
              </div>
            </div>
            <div v-if="chartPeriod === 'custom'" class="flex gap-2 items-center mt-2 flex-wrap">
              <UInput v-model="customFrom" type="date" size="xs" :max="customTo" />
              <span class="text-xs text-gray-500">to</span>
              <UInput v-model="customTo" type="date" size="xs" :min="customFrom" :max="todayStr()" />
            </div>
          </template>

          <!-- Chart -->
          <div class="relative min-h-[340px]">
            <div v-if="historyLoading" class="absolute inset-0 flex items-center justify-center z-10 bg-white/50 dark:bg-gray-900/50 rounded-lg">
              <UIcon name="i-lucide-loader-circle" class="w-6 h-6 text-primary-500 animate-spin" />
            </div>
            <AppChart
              type="line"
              :height="320"
              :options="chartOptions"
              :series="chartSeries"
            />
          </div>

          <!-- Stats bar -->
          <div v-if="stats" class="mt-2 pt-3 border-t border-gray-100 dark:border-gray-800">
            <div class="flex gap-x-6 gap-y-2 flex-wrap text-xs text-gray-500 dark:text-gray-400">
              <span>Min <strong class="text-gray-700 dark:text-gray-200">{{ stats.humidity.min.toFixed(1) }}%</strong></span>
              <span>Max <strong class="text-gray-700 dark:text-gray-200">{{ stats.humidity.max.toFixed(1) }}%</strong></span>
              <span>Avg <strong class="text-gray-700 dark:text-gray-200">{{ stats.humidity.avg.toFixed(1) }}%</strong></span>
              <span>{{ stats.humidity.count }} readings</span>
              <!-- Watering events -->
              <div v-if="stats.wateringCount > 0">
                <span class="flex items-center gap-1">
                  <span class="inline-block w-2.5 h-0.5 bg-blue-400 border-b border-dashed border-blue-400" />
                  <strong class="text-gray-700 dark:text-gray-200">{{ stats.wateringCount }}</strong>
                  watering {{ stats.wateringCount === 1 ? 'event' : 'events' }} in this period
                </span>
              </div>
            </div>
          </div>
        </UCard>
      </div>
    </div>
  </div>
</template>
