export interface Device {
  id: string
  name: string
  paired: boolean
  offlineAfterMinutes: number
  lastSeenAt: string | null
  pairingCode: string | null
  pairingCodeExpiresAt: string | null
  createdAt: string
  updatedAt: string
}

export function useDevices() {
  const devices = ref<Device[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function fetchDevices() {
    loading.value = true
    error.value = null
    try {
      devices.value = await $fetch<Device[]>('/api/plants/devices')
    } catch (err: unknown) {
      error.value = extractMessage(err)
    } finally {
      loading.value = false
    }
  }

  async function registerDevice(name: string, offlineAfterMinutes?: number): Promise<Device> {
    return $fetch<Device>('/api/plants/devices', {
      method: 'POST',
      body: { name, offlineAfterMinutes },
    })
  }

  async function updateDevice(
    id: string,
    data: Partial<{ name: string; offlineAfterMinutes: number }>,
  ): Promise<Device> {
    return $fetch<Device>(`/api/plants/devices/${id}`, { method: 'PUT', body: data })
  }

  async function deleteDevice(id: string): Promise<void> {
    await $fetch(`/api/plants/devices/${id}`, { method: 'DELETE' })
  }

  function isOnline(device: Device): boolean {
    if (!device.lastSeenAt) return false
    const elapsed = Date.now() - new Date(device.lastSeenAt).getTime()
    return elapsed < device.offlineAfterMinutes * 60 * 1000
  }

  return {
    devices,
    loading,
    error,
    fetchDevices,
    registerDevice,
    updateDevice,
    deleteDevice,
    isOnline,
  }
}

function extractMessage(err: unknown): string {
  const e = err as { data?: { message?: string }; message?: string }
  return e?.data?.message ?? e?.message ?? 'Something went wrong'
}
