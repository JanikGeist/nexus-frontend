<script setup lang="ts">
import type { Plant, Room } from '~/composables/usePlants'

const { plants, rooms, loading, error, fetchPlants, fetchRooms, deletePlant } = usePlants()
const toast = useToast()
const router = useRouter()

const refreshing = ref(false)

async function refresh() {
  refreshing.value = true
  try {
    await Promise.all([fetchPlants(), fetchRooms()])
  } finally {
    refreshing.value = false
  }
}

let refreshTimer: ReturnType<typeof setInterval>

onMounted(async () => {
  await refresh()
  refreshTimer = setInterval(() => { if (!refreshing.value) refresh() }, 120_000)
})

onUnmounted(() => clearInterval(refreshTimer))

const plantsByRoom = computed(() => {
  const unassigned: Plant[] = []
  const byRoom = new Map<string, { room: Room; plants: Plant[] }>()
  for (const room of rooms.value) {
    byRoom.set(room.id, { room, plants: [] })
  }
  for (const plant of plants.value) {
    if (plant.roomId && byRoom.has(plant.roomId)) {
      byRoom.get(plant.roomId)!.plants.push(plant)
    } else {
      unassigned.push(plant)
    }
  }
  return { byRoom: [...byRoom.values()].filter(g => g.plants.length > 0), unassigned }
})

// ── Add plant wizard ──────────────────────────────────────────────────────────

const wizardOpen = ref(false)

async function onWizardComplete(plantId: string) {
  wizardOpen.value = false
  await fetchPlants()
  router.push(`/plants/${plantId}`)
}

// ── Delete ────────────────────────────────────────────────────────────────────

const deletingId = ref<string | null>(null)

async function handleDelete(plant: Plant) {
  try {
    await deletePlant(plant.id)
    await fetchPlants()
    toast.add({ title: `"${plant.name}" deleted`, color: 'success' })
  } catch (err: unknown) {
    toast.add({ title: 'Failed to delete plant', description: String(err), color: 'error' })
  } finally {
    deletingId.value = null
  }
}

// ── Humidity status helpers ───────────────────────────────────────────────────

function humidityDotColor(plant: Plant): string {
  const h = plant.latestHumidity ?? null
  if (plant.deviceId === null || h === null) return 'bg-gray-300 dark:bg-gray-600'
  if (h >= plant.wateringThreshold) return 'bg-green-500'
  if (h >= plant.wateringThreshold - 10) return 'bg-yellow-400'
  return 'bg-red-500'
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">
        Plants
      </h1>
      <div class="flex items-center gap-2">
        <UButton variant="ghost" size="sm" icon="i-lucide-cpu" to="/plants/devices">
          Devices
        </UButton>
        <UButton variant="ghost" size="sm" icon="i-lucide-refresh-cw" :loading="refreshing" @click="refresh" />
        <UButton icon="i-lucide-plus" size="sm" @click="wizardOpen = true">
          Add Plant
        </UButton>
      </div>
    </div>

    <div v-if="loading" class="flex justify-center py-16">
      <UIcon name="i-lucide-loader-circle" class="w-6 h-6 animate-spin text-gray-400" />
    </div>

    <div v-else-if="error" class="text-red-500 text-sm py-8 text-center">
      {{ error }}
    </div>

    <div v-else-if="plants.length === 0" class="text-center text-gray-400 text-sm py-16 border border-dashed rounded-lg">
      <UIcon name="i-lucide-leaf" class="w-8 h-8 mb-2 mx-auto" />
      <p>No plants yet. Add your first plant to get started.</p>
    </div>

    <div v-else class="space-y-8">
      <div v-for="{ room, plants: roomPlants } in plantsByRoom.byRoom" :key="room.id">
        <h2 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <UIcon name="i-lucide-door-open" class="w-3.5 h-3.5" />
          {{ room.name }}
        </h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <UCard
            v-for="plant in roomPlants"
            :key="plant.id"
            class="cursor-pointer hover:ring-1 hover:ring-primary-300 transition"
            @click="router.push(`/plants/${plant.id}`)"
          >
            <div class="flex items-start gap-3">
              <div class="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                <img v-if="plant.photoUrl" :src="plant.photoUrl" :alt="plant.name" class="w-full h-full object-cover">
                <UIcon v-else name="i-lucide-leaf" class="w-5 h-5 text-gray-400" />
              </div>
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-1.5">
                  <span :class="['w-2 h-2 rounded-full flex-shrink-0', humidityDotColor(plant)]" />
                  <p class="text-sm font-semibold truncate">
                    {{ plant.name }}
                  </p>
                </div>
                <p v-if="plant.species" class="text-xs text-gray-500 truncate mt-0.5 italic">
                  {{ plant.species }}
                </p>
                <p class="text-xs text-gray-400 mt-1">
                  Threshold: {{ plant.wateringThreshold }}%
                </p>
              </div>
              <div class="flex-shrink-0 flex gap-1">
                <UButton
                  v-if="deletingId !== plant.id"
                  size="xs"
                  variant="ghost"
                  color="error"
                  icon="i-lucide-trash-2"
                  @click.stop="deletingId = plant.id"
                />
                <template v-else>
                  <UButton size="xs" color="error" @click.stop="handleDelete(plant)">
                    Delete
                  </UButton>
                  <UButton size="xs" variant="ghost" @click.stop="deletingId = null">
                    Cancel
                  </UButton>
                </template>
              </div>
            </div>
          </UCard>
        </div>
      </div>

      <div v-if="plantsByRoom.unassigned.length > 0">
        <h2 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <UIcon name="i-lucide-inbox" class="w-3.5 h-3.5" />
          No Room
        </h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <UCard
            v-for="plant in plantsByRoom.unassigned"
            :key="plant.id"
            class="cursor-pointer hover:ring-1 hover:ring-primary-300 transition"
            @click="router.push(`/plants/${plant.id}`)"
          >
            <div class="flex items-start gap-3">
              <div class="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
                <img v-if="plant.photoUrl" :src="plant.photoUrl" :alt="plant.name" class="w-full h-full object-cover">
                <UIcon v-else name="i-lucide-leaf" class="w-5 h-5 text-gray-400" />
              </div>
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-1.5">
                  <span :class="['w-2 h-2 rounded-full flex-shrink-0', humidityDotColor(plant)]" />
                  <p class="text-sm font-semibold truncate">
                    {{ plant.name }}
                  </p>
                </div>
                <p v-if="plant.species" class="text-xs text-gray-500 truncate mt-0.5 italic">
                  {{ plant.species }}
                </p>
                <p class="text-xs text-gray-400 mt-1">
                  Threshold: {{ plant.wateringThreshold }}%
                </p>
              </div>
              <div class="flex-shrink-0 flex gap-1">
                <UButton
                  v-if="deletingId !== plant.id"
                  size="xs"
                  variant="ghost"
                  color="error"
                  icon="i-lucide-trash-2"
                  @click.stop="deletingId = plant.id"
                />
                <template v-else>
                  <UButton size="xs" color="error" @click.stop="handleDelete(plant)">
                    Delete
                  </UButton>
                  <UButton size="xs" variant="ghost" @click.stop="deletingId = null">
                    Cancel
                  </UButton>
                </template>
              </div>
            </div>
          </UCard>
        </div>
      </div>
    </div>

    <UModal v-model:open="wizardOpen" title="Add Plant" :ui="{ width: 'sm:max-w-lg' }" :dismissible="false">
      <template #body>
        <PlantsCreateWizard
          @complete="onWizardComplete"
          @cancel="wizardOpen = false"
        />
      </template>
    </UModal>
  </div>
</template>
