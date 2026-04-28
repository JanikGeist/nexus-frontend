<script setup lang="ts">
import type { Device } from '~/composables/useDevices'

const emit = defineEmits<{
  complete: [plantId: string]
  cancel: []
}>()

const toast = useToast()

const { devices, fetchDevices, registerDevice } = useDevices()
const { rooms, plants, fetchRooms, fetchPlants, createRoom, createPlant } = usePlants()

// ── Step management ───────────────────────────────────────────────────────────

const step = ref<0 | 1 | 2>(0)
const STEP_LABELS = ['Device', 'Room', 'Plant details']

// ── Initial data load ─────────────────────────────────────────────────────────

const initialLoading = ref(true)

onMounted(async () => {
  await Promise.all([fetchDevices(), fetchRooms(), fetchPlants()])
  initialLoading.value = false
})

// ── Step 0: Device ────────────────────────────────────────────────────────────

const selectedDeviceId = ref<string | null>(null)
const showNewDeviceForm = ref(false)
const newDeviceName = ref('')
const newDeviceMinutes = ref(1440)
const registeringDevice = ref(false)
const justCreatedDevice = ref<Device | null>(null)

const availableDevices = computed(() => {
  const assigned = new Set(plants.value.map(p => p.deviceId).filter(Boolean))
  return devices.value.filter(d => !assigned.has(d.id))
})

const selectedDevice = computed(() => devices.value.find(d => d.id === selectedDeviceId.value) ?? null)

function pickDevice(id: string) {
  selectedDeviceId.value = id === selectedDeviceId.value ? null : id
}

function openNewDeviceForm() {
  showNewDeviceForm.value = true
  newDeviceName.value = ''
  newDeviceMinutes.value = 1440
}

async function submitNewDevice() {
  if (!newDeviceName.value.trim()) return
  registeringDevice.value = true
  try {
    const device = await registerDevice(newDeviceName.value.trim(), newDeviceMinutes.value)
    await fetchDevices()
    justCreatedDevice.value = device
    selectedDeviceId.value = device.id
    showNewDeviceForm.value = false
  }
  catch (err: unknown) {
    toast.add({ title: 'Failed to register device', description: String(err), color: 'error' })
  }
  finally {
    registeringDevice.value = false
  }
}

const copiedCode = ref(false)
async function copyCode(code: string) {
  await navigator.clipboard.writeText(code)
  copiedCode.value = true
  setTimeout(() => { copiedCode.value = false }, 2000)
}

// ── Step 1: Room ──────────────────────────────────────────────────────────────

const selectedRoomId = ref<string | null>(null)
const showNewRoomForm = ref(false)
const newRoomName = ref('')
const creatingRoom = ref(false)

const selectedRoom = computed(() => rooms.value.find(r => r.id === selectedRoomId.value) ?? null)

function pickRoom(id: string) {
  selectedRoomId.value = id === selectedRoomId.value ? null : id
}

function openNewRoomForm() {
  showNewRoomForm.value = true
  newRoomName.value = ''
}

async function submitNewRoom() {
  if (!newRoomName.value.trim()) return
  creatingRoom.value = true
  try {
    const room = await createRoom(newRoomName.value.trim())
    await fetchRooms()
    selectedRoomId.value = room.id
    showNewRoomForm.value = false
  }
  catch (err: unknown) {
    toast.add({ title: 'Failed to create room', description: String(err), color: 'error' })
  }
  finally {
    creatingRoom.value = false
  }
}

// ── Step 2: Plant details ─────────────────────────────────────────────────────

const plantName = ref('')
const plantSpecies = ref('')
const plantThreshold = ref(30)
const creating = ref(false)

async function submit() {
  if (!plantName.value.trim()) return
  creating.value = true
  try {
    const plant = await createPlant({
      name: plantName.value.trim(),
      species: plantSpecies.value.trim() || undefined,
      roomId: selectedRoomId.value ?? undefined,
      deviceId: selectedDeviceId.value ?? undefined,
      wateringThreshold: plantThreshold.value,
    })
    emit('complete', plant.id)
  }
  catch (err: unknown) {
    toast.add({ title: 'Failed to create plant', description: String(err), color: 'error' })
  }
  finally {
    creating.value = false
  }
}

// ── Navigation ────────────────────────────────────────────────────────────────

function next() {
  if (step.value < 2) step.value = (step.value + 1) as 0 | 1 | 2
}

function back() {
  if (step.value > 0) step.value = (step.value - 1) as 0 | 1 | 2
  if (step.value === 0) {
    showNewDeviceForm.value = false
  }
  if (step.value === 1) {
    showNewRoomForm.value = false
  }
}
</script>

<template>
  <div>
    <!-- Step indicator -->
    <div class="flex items-center gap-0 mb-8 px-1">
      <template v-for="(label, i) in STEP_LABELS" :key="i">
        <div class="flex items-center gap-2 flex-1">
          <div
            :class="[
              'w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold flex-shrink-0 transition-colors',
              step === i
                ? 'bg-primary-500 text-white'
                : step > i
                  ? 'bg-primary-100 dark:bg-primary-900 text-primary-600 dark:text-primary-300'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-400',
            ]"
          >
            <UIcon v-if="step > i" name="i-lucide-check" class="w-3.5 h-3.5" />
            <span v-else>{{ i + 1 }}</span>
          </div>
          <span
            :class="[
              'text-sm font-medium hidden sm:block',
              step === i ? 'text-gray-900 dark:text-gray-100' : 'text-gray-400',
            ]"
          >{{ label }}</span>
        </div>
        <div v-if="i < STEP_LABELS.length - 1" class="flex-1 h-px bg-gray-200 dark:bg-gray-700 mx-3 max-w-12" />
      </template>
    </div>

    <!-- Loading -->
    <div v-if="initialLoading" class="flex justify-center py-12">
      <UIcon name="i-lucide-loader-circle" class="w-6 h-6 animate-spin text-gray-400" />
    </div>

    <template v-else>
      <!-- ── Step 0: Device ─────────────────────────────────────────── -->
      <div v-if="step === 0" class="space-y-4">
        <div>
          <p class="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Which device will monitor this plant?
          </p>
          <p class="text-xs text-gray-500 mt-0.5">
            Select an existing device, register a new one, or skip.
          </p>
        </div>

        <!-- Just-created device pairing code banner -->
        <div v-if="justCreatedDevice" class="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3">
          <div class="flex items-center gap-2 mb-1.5">
            <UIcon name="i-lucide-info" class="w-4 h-4 text-amber-500 flex-shrink-0" />
            <p class="text-xs font-medium text-amber-700 dark:text-amber-300">
              Device registered — pair it using this code:
            </p>
          </div>
          <div class="flex items-center gap-2">
            <code class="text-lg font-mono tracking-widest bg-white dark:bg-gray-900 border border-amber-200 dark:border-amber-700 rounded px-3 py-1">
              {{ justCreatedDevice.pairingCode }}
            </code>
            <UButton
              size="xs"
              variant="ghost"
              :icon="copiedCode ? 'i-lucide-check' : 'i-lucide-copy'"
              :color="copiedCode ? 'success' : 'default'"
              @click="copyCode(justCreatedDevice!.pairingCode!)"
            />
          </div>
          <p class="text-xs text-amber-600 dark:text-amber-400 mt-1">
            Flash this to your device now or come back to it later. The plant can be created without the device being paired yet.
          </p>
        </div>

        <!-- Device list -->
        <div v-if="availableDevices.length > 0" class="space-y-2">
          <button
            v-for="device in availableDevices"
            :key="device.id"
            type="button"
            :class="[
              'w-full text-left rounded-lg border px-3 py-2.5 flex items-center gap-3 transition-colors',
              selectedDeviceId === device.id
                ? 'border-primary-400 bg-primary-50 dark:bg-primary-950/40 dark:border-primary-600'
                : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600',
            ]"
            @click="pickDevice(device.id)"
          >
            <div
              :class="[
                'w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center',
                selectedDeviceId === device.id
                  ? 'border-primary-500 bg-primary-500'
                  : 'border-gray-300 dark:border-gray-600',
              ]"
            >
              <div v-if="selectedDeviceId === device.id" class="w-1.5 h-1.5 rounded-full bg-white" />
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm font-medium truncate">
                {{ device.name }}
              </p>
              <p class="text-xs text-gray-500">
                {{ device.paired ? 'Paired' : 'Awaiting pairing' }}
              </p>
            </div>
            <UBadge v-if="!device.paired" size="xs" color="warning" variant="subtle">
              Unpaired
            </UBadge>
          </button>
        </div>

        <p v-else-if="!showNewDeviceForm" class="text-sm text-gray-400 text-center py-2">
          No available devices. Register one below or skip.
        </p>

        <!-- Inline new device form -->
        <div v-if="showNewDeviceForm" class="rounded-lg border border-gray-200 dark:border-gray-700 p-3 space-y-3">
          <p class="text-sm font-medium">
            Register new device
          </p>
          <UFormField label="Device name">
            <UInput v-model="newDeviceName" placeholder="Bedroom Sensor" autofocus class="w-full" @keyup.enter="submitNewDevice" />
          </UFormField>
          <UFormField label="Mark offline after (minutes)">
            <UInput v-model.number="newDeviceMinutes" type="number" :min="1" class="w-full" />
          </UFormField>
          <div class="flex gap-2">
            <UButton size="sm" :loading="registeringDevice" :disabled="!newDeviceName.trim()" @click="submitNewDevice">
              Register
            </UButton>
            <UButton size="sm" variant="ghost" @click="showNewDeviceForm = false">
              Cancel
            </UButton>
          </div>
        </div>

        <UButton v-if="!showNewDeviceForm" variant="outline" size="sm" icon="i-lucide-plus" @click="openNewDeviceForm">
          Register new device
        </UButton>
      </div>

      <!-- ── Step 1: Room ───────────────────────────────────────────── -->
      <div v-else-if="step === 1" class="space-y-4">
        <div>
          <p class="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Where will this plant live?
          </p>
          <p class="text-xs text-gray-500 mt-0.5">
            Select a room, create a new one, or skip.
          </p>
        </div>

        <div v-if="rooms.length > 0" class="space-y-2">
          <button
            v-for="room in rooms"
            :key="room.id"
            type="button"
            :class="[
              'w-full text-left rounded-lg border px-3 py-2.5 flex items-center gap-3 transition-colors',
              selectedRoomId === room.id
                ? 'border-primary-400 bg-primary-50 dark:bg-primary-950/40 dark:border-primary-600'
                : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600',
            ]"
            @click="pickRoom(room.id)"
          >
            <div
              :class="[
                'w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center',
                selectedRoomId === room.id
                  ? 'border-primary-500 bg-primary-500'
                  : 'border-gray-300 dark:border-gray-600',
              ]"
            >
              <div v-if="selectedRoomId === room.id" class="w-1.5 h-1.5 rounded-full bg-white" />
            </div>
            <div class="flex items-center gap-2 flex-1 min-w-0">
              <UIcon name="i-lucide-door-open" class="w-4 h-4 text-gray-400 flex-shrink-0" />
              <p class="text-sm font-medium truncate">
                {{ room.name }}
              </p>
            </div>
          </button>
        </div>

        <p v-else-if="!showNewRoomForm" class="text-sm text-gray-400 text-center py-2">
          No rooms yet. Create one below or skip.
        </p>

        <!-- Inline new room form -->
        <div v-if="showNewRoomForm" class="rounded-lg border border-gray-200 dark:border-gray-700 p-3 space-y-3">
          <p class="text-sm font-medium">
            Create new room
          </p>
          <UFormField label="Room name">
            <UInput v-model="newRoomName" placeholder="Living Room" autofocus class="w-full" @keyup.enter="submitNewRoom" />
          </UFormField>
          <div class="flex gap-2">
            <UButton size="sm" :loading="creatingRoom" :disabled="!newRoomName.trim()" @click="submitNewRoom">
              Create
            </UButton>
            <UButton size="sm" variant="ghost" @click="showNewRoomForm = false">
              Cancel
            </UButton>
          </div>
        </div>

        <UButton v-if="!showNewRoomForm" variant="outline" size="sm" icon="i-lucide-plus" @click="openNewRoomForm">
          Create new room
        </UButton>
      </div>

      <!-- ── Step 2: Plant details ──────────────────────────────────── -->
      <div v-else-if="step === 2" class="space-y-4">
        <div>
          <p class="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Tell us about your plant
          </p>
        </div>

        <!-- Selection summary -->
        <div class="flex flex-wrap gap-2">
          <div class="flex items-center gap-1.5 text-xs bg-gray-100 dark:bg-gray-800 rounded-full px-2.5 py-1">
            <UIcon name="i-lucide-cpu" class="w-3 h-3 text-gray-500" />
            <span class="text-gray-600 dark:text-gray-400">{{ selectedDevice ? selectedDevice.name : 'No device' }}</span>
          </div>
          <div class="flex items-center gap-1.5 text-xs bg-gray-100 dark:bg-gray-800 rounded-full px-2.5 py-1">
            <UIcon name="i-lucide-door-open" class="w-3 h-3 text-gray-500" />
            <span class="text-gray-600 dark:text-gray-400">{{ selectedRoom ? selectedRoom.name : 'No room' }}</span>
          </div>
        </div>

        <UFormField label="Name" required>
          <UInput v-model="plantName" placeholder="My Monstera" autofocus class="w-full" />
        </UFormField>
        <UFormField label="Species">
          <UInput v-model="plantSpecies" placeholder="Monstera deliciosa" class="w-full" />
        </UFormField>
        <UFormField label="Watering threshold (% humidity)">
          <UInput v-model.number="plantThreshold" type="number" :min="0" :max="100" class="w-full" />
          <template #help>
            A notification is sent when humidity drops below this level.
          </template>
        </UFormField>
      </div>
    </template>

    <!-- Footer navigation -->
    <div class="flex items-center justify-between mt-8 pt-4 border-t border-gray-100 dark:border-gray-800">
      <UButton variant="ghost" @click="step === 0 ? emit('cancel') : back()">
        {{ step === 0 ? 'Cancel' : '← Back' }}
      </UButton>
      <div class="flex items-center gap-2">
        <span class="text-xs text-gray-400">{{ step + 1 }} / {{ STEP_LABELS.length }}</span>
        <UButton
          v-if="step < 2"
          :disabled="initialLoading"
          @click="next"
        >
          Next →
        </UButton>
        <UButton
          v-else
          :loading="creating"
          :disabled="!plantName.trim()"
          @click="submit"
        >
          Create plant
        </UButton>
      </div>
    </div>
  </div>
</template>
