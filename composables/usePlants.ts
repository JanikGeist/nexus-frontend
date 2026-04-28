export interface Room {
  id: string
  name: string
  createdAt: string
  updatedAt: string
}

export interface Plant {
  id: string
  name: string
  species: string | null
  photoFileId: string | null
  photoUrl: string | null
  roomId: string | null
  deviceId: string | null
  wateringThreshold: number
  ownerUserId: string
  createdAt: string
  updatedAt: string
  latestHumidity?: number | null
  latestReadingAt?: string | null
}

export interface Reading {
  id: string
  plantId: string
  humidity: number
  temperature: number | null
  recordedAt: string
}

export interface WateringEvent {
  id: string
  plantId: string
  humidityBefore: number | null
  humidityAfter: number | null
  wateredAt: string
}

export function usePlants() {
  const plants = ref<Plant[]>([])
  const rooms = ref<Room[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function fetchPlants() {
    loading.value = true
    error.value = null
    try {
      plants.value = await $fetch<Plant[]>('/api/plants')
    } catch (err: unknown) {
      error.value = extractMessage(err)
    } finally {
      loading.value = false
    }
  }

  async function fetchRooms() {
    rooms.value = await $fetch<Room[]>('/api/plants/rooms')
  }

  async function createPlant(data: {
    name: string
    species?: string
    roomId?: string
    deviceId?: string
    photoFileId?: string
    wateringThreshold?: number
  }): Promise<Plant> {
    return $fetch<Plant>('/api/plants', { method: 'POST', body: data })
  }

  async function updatePlant(
    id: string,
    data: Partial<{
      name: string
      species: string | null
      roomId: string | null
      deviceId: string | null
      photoFileId: string | null
      wateringThreshold: number
    }>,
  ): Promise<Plant> {
    return $fetch<Plant>(`/api/plants/${id}`, { method: 'PUT', body: data })
  }

  async function deletePlant(id: string): Promise<void> {
    await $fetch(`/api/plants/${id}`, { method: 'DELETE' })
  }

  async function fetchReadings(
    plantId: string,
    params: { from?: string; to?: string; cursor?: string; limit?: number } = {},
  ): Promise<{ data: Reading[]; nextCursor: string | null }> {
    return $fetch(`/api/plants/${plantId}/readings`, { query: params })
  }

  async function fetchWateringEvents(plantId: string): Promise<WateringEvent[]> {
    return $fetch<WateringEvent[]>(`/api/plants/${plantId}/watering-events`)
  }

  async function createRoom(name: string): Promise<Room> {
    return $fetch<Room>('/api/plants/rooms', { method: 'POST', body: { name } })
  }

  async function updateRoom(id: string, name: string): Promise<Room> {
    return $fetch<Room>(`/api/plants/rooms/${id}`, { method: 'PUT', body: { name } })
  }

  async function deleteRoom(id: string): Promise<void> {
    await $fetch(`/api/plants/rooms/${id}`, { method: 'DELETE' })
  }

  return {
    plants,
    rooms,
    loading,
    error,
    fetchPlants,
    fetchRooms,
    createPlant,
    updatePlant,
    deletePlant,
    fetchReadings,
    fetchWateringEvents,
    createRoom,
    updateRoom,
    deleteRoom,
  }
}

function extractMessage(err: unknown): string {
  const e = err as { data?: { message?: string }; message?: string }
  return e?.data?.message ?? e?.message ?? 'Something went wrong'
}
