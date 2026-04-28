<script setup lang="ts">
import type { Device } from '~/composables/useDevices'

const { devices, loading, error, fetchDevices, registerDevice, updateDevice, deleteDevice, isOnline } = useDevices()
const toast = useToast()

onMounted(() => fetchDevices())

// ── Register device ───────────────────────────────────────────────────────────

const addOpen = ref(false)
const addName = ref('')
const addOfflineMinutes = ref(1440)
const adding = ref(false)
const newDevice = ref<Device | null>(null)

async function submitRegister() {
  if (!addName.value.trim()) return
  adding.value = true
  try {
    const device = await registerDevice(addName.value.trim(), addOfflineMinutes.value)
    newDevice.value = device
    await fetchDevices()
    addName.value = ''
    addOfflineMinutes.value = 1440
  } catch (err: unknown) {
    toast.add({ title: 'Failed to register device', description: String(err), color: 'error' })
    addOpen.value = false
  } finally {
    adding.value = false
  }
}

function closeAdd() {
  addOpen.value = false
  newDevice.value = null
}

// ── Inline edit ───────────────────────────────────────────────────────────────

const editingId = ref<string | null>(null)
const editName = ref('')
const editOfflineMinutes = ref(1440)
const savingId = ref<string | null>(null)

function startEdit(device: Device) {
  editingId.value = device.id
  editName.value = device.name
  editOfflineMinutes.value = device.offlineAfterMinutes
}

function cancelEdit() {
  editingId.value = null
}

async function saveEdit(device: Device) {
  savingId.value = device.id
  try {
    await updateDevice(device.id, { name: editName.value.trim(), offlineAfterMinutes: editOfflineMinutes.value })
    await fetchDevices()
    editingId.value = null
    toast.add({ title: 'Device updated', color: 'success' })
  } catch (err: unknown) {
    toast.add({ title: 'Failed to update device', description: String(err), color: 'error' })
  } finally {
    savingId.value = null
  }
}

// ── Delete ────────────────────────────────────────────────────────────────────

const deletingId = ref<string | null>(null)

async function handleDelete(device: Device) {
  try {
    await deleteDevice(device.id)
    await fetchDevices()
    toast.add({ title: `"${device.name}" removed`, color: 'success' })
  } catch (err: unknown) {
    toast.add({ title: 'Failed to delete device', description: String(err), color: 'error' })
  } finally {
    deletingId.value = null
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatLastSeen(device: Device): string {
  if (!device.lastSeenAt) return 'Never'
  const diff = Date.now() - new Date(device.lastSeenAt).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

function offlineLabel(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h}h ${m}m` : `${h}h`
}

const copiedCode = ref(false)

async function copyPairingCode(code: string) {
  await navigator.clipboard.writeText(code)
  copiedCode.value = true
  setTimeout(() => { copiedCode.value = false }, 2000)
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-2">
        <UButton variant="ghost" size="sm" icon="i-lucide-arrow-left" to="/plants">
          Plants
        </UButton>
        <h1 class="text-2xl font-bold">
          Devices
        </h1>
      </div>
      <UButton icon="i-lucide-plus" size="sm" @click="addOpen = true">
        Add Device
      </UButton>
    </div>

    <div v-if="loading" class="flex justify-center py-16">
      <UIcon name="i-lucide-loader-circle" class="w-6 h-6 animate-spin text-gray-400" />
    </div>

    <div v-else-if="error" class="text-red-500 text-sm py-8 text-center">
      {{ error }}
    </div>

    <div v-else-if="devices.length === 0" class="text-center text-gray-400 text-sm py-16 border border-dashed rounded-lg">
      <UIcon name="i-lucide-cpu" class="w-8 h-8 mb-2 mx-auto" />
      <p>No devices registered yet.</p>
    </div>

    <div v-else class="space-y-3">
      <UCard v-for="device in devices" :key="device.id">
        <!-- Normal view -->
        <div v-if="editingId !== device.id" class="flex items-center gap-3">
          <div class="flex-shrink-0">
            <span
              :class="[
                'w-3 h-3 rounded-full block',
                !device.paired ? 'bg-gray-300 dark:bg-gray-600'
                : isOnline(device) ? 'bg-green-500'
                : 'bg-red-500',
              ]"
              :title="!device.paired ? 'Not paired' : isOnline(device) ? 'Online' : 'Offline'"
            />
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-semibold truncate">
              {{ device.name }}
            </p>
            <div class="flex items-center gap-3 mt-0.5 text-xs text-gray-400">
              <span v-if="!device.paired" class="text-amber-500">Awaiting pairing</span>
              <span v-else>
                Last seen: {{ formatLastSeen(device) }}
              </span>
              <span>Offline after: {{ offlineLabel(device.offlineAfterMinutes) }}</span>
            </div>

            <!-- Pairing code display (if unpaired and code still valid) -->
            <div v-if="!device.paired && device.pairingCode" class="mt-2 flex items-center gap-2">
              <code class="text-xs bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded font-mono tracking-widest">
                {{ device.pairingCode }}
              </code>
              <UButton
                size="xs"
                variant="ghost"
                :icon="copiedCode ? 'i-lucide-check' : 'i-lucide-copy'"
                :color="copiedCode ? 'success' : 'default'"
                @click="copyPairingCode(device.pairingCode!)"
              />
              <span v-if="device.pairingCodeExpiresAt" class="text-xs text-gray-400">
                expires {{ new Date(device.pairingCodeExpiresAt).toLocaleTimeString() }}
              </span>
            </div>
          </div>
          <div class="flex-shrink-0 flex gap-1">
            <UButton size="xs" variant="ghost" icon="i-lucide-pencil" @click="startEdit(device)" />
            <UButton
              v-if="deletingId !== device.id"
              size="xs"
              variant="ghost"
              color="error"
              icon="i-lucide-trash-2"
              @click="deletingId = device.id"
            />
            <template v-else>
              <UButton size="xs" color="error" @click="handleDelete(device)">
                Delete
              </UButton>
              <UButton size="xs" variant="ghost" @click="deletingId = null">
                Cancel
              </UButton>
            </template>
          </div>
        </div>

        <!-- Edit view -->
        <div v-else class="space-y-3">
          <div class="flex gap-3">
            <UFormField label="Name" class="flex-1">
              <UInput v-model="editName" autofocus class="w-full" />
            </UFormField>
            <UFormField label="Offline after (minutes)">
              <UInput v-model.number="editOfflineMinutes" type="number" :min="1" class="w-full" />
            </UFormField>
          </div>
          <div class="flex justify-end gap-2">
            <UButton size="sm" variant="ghost" @click="cancelEdit">
              Cancel
            </UButton>
            <UButton size="sm" :loading="savingId === device.id" @click="saveEdit(device)">
              Save
            </UButton>
          </div>
        </div>
      </UCard>
    </div>

    <!-- Add device modal -->
    <UModal v-model:open="addOpen" :title="newDevice ? 'Pair Your Device' : 'Add Device'" :dismissible="!newDevice">
      <template #body>
        <!-- Step 1: form -->
        <div v-if="!newDevice" class="space-y-4">
          <UFormField label="Device name" required>
            <UInput v-model="addName" placeholder="Bedroom Sensor" autofocus class="w-full" />
          </UFormField>
          <UFormField label="Mark offline after (minutes)">
            <UInput v-model.number="addOfflineMinutes" type="number" :min="1" class="w-full" />
            <p class="text-xs text-gray-400 mt-1">
              Default: 1440 min (24 hours)
            </p>
          </UFormField>
        </div>

        <!-- Step 2: pairing code -->
        <div v-else class="space-y-4">
          <p class="text-sm text-gray-600 dark:text-gray-400">
            Flash the firmware to your device and enter the code below when prompted:
          </p>
          <div class="flex items-center justify-center gap-3 py-4">
            <code class="text-2xl font-mono tracking-widest bg-gray-100 dark:bg-gray-800 px-4 py-2 rounded-lg">
              {{ newDevice.pairingCode }}
            </code>
            <UButton
              variant="ghost"
              :icon="copiedCode ? 'i-lucide-check' : 'i-lucide-copy'"
              :color="copiedCode ? 'success' : 'default'"
              @click="copyPairingCode(newDevice!.pairingCode!)"
            />
          </div>
          <p v-if="newDevice.pairingCodeExpiresAt" class="text-xs text-center text-amber-500">
            Code expires at {{ new Date(newDevice.pairingCodeExpiresAt).toLocaleTimeString() }}
          </p>
          <p class="text-xs text-gray-400 text-center">
            The device will appear as online once it claims this code and starts sending readings.
          </p>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <template v-if="!newDevice">
            <UButton variant="ghost" @click="closeAdd">
              Cancel
            </UButton>
            <UButton :loading="adding" :disabled="!addName.trim()" @click="submitRegister">
              Register
            </UButton>
          </template>
          <UButton v-else @click="closeAdd">
            Done
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
