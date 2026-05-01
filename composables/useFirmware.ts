export interface FirmwareVersion {
  id: string
  version: string
  fileName: string
  isActive: boolean
  createdAt: string
}

export function useFirmware() {
  const versions = ref<FirmwareVersion[]>([])
  const loading = ref(false)
  const toast = useToast()

  async function fetchVersions() {
    loading.value = true
    try {
      versions.value = await $fetch<FirmwareVersion[]>('/api/devices/firmware/versions')
    }
    catch {
      toast.add({ title: 'Failed to load firmware versions', color: 'red' })
    }
    finally {
      loading.value = false
    }
  }

  async function upload(file: File, version: string): Promise<boolean> {
    const form = new FormData()
    form.append('file', file)
    form.append('version', version)
    try {
      await $fetch('/api/devices/firmware', { method: 'POST', body: form })
      toast.add({ title: `Firmware ${version} uploaded`, color: 'green' })
      await fetchVersions()
      return true
    }
    catch (err: unknown) {
      const msg = (err as { data?: { message?: string } })?.data?.message
      toast.add({ title: msg ?? 'Upload failed', color: 'red' })
      return false
    }
  }

  async function activate(id: string) {
    try {
      await $fetch(`/api/devices/firmware/${id}/activate`, { method: 'PATCH' })
      toast.add({ title: 'Firmware activated', color: 'green' })
      await fetchVersions()
    }
    catch {
      toast.add({ title: 'Failed to activate firmware', color: 'red' })
    }
  }

  async function deleteVersion(id: string) {
    try {
      await $fetch(`/api/devices/firmware/${id}`, { method: 'DELETE' })
      toast.add({ title: 'Version deleted', color: 'green' })
      await fetchVersions()
    }
    catch (err: unknown) {
      const msg = (err as { data?: { message?: string } })?.data?.message
      toast.add({ title: msg ?? 'Failed to delete version', color: 'red' })
    }
  }

  return { versions, loading, fetchVersions, upload, activate, deleteVersion }
}
