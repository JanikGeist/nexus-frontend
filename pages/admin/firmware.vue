<script setup lang="ts">
definePageMeta({
  middleware: ['admin'],
})

const { versions, loading, fetchVersions, upload, activate, deleteVersion } = useFirmware()

const versionInput = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)

onMounted(fetchVersions)

async function handleUpload() {
  const file = fileInput.value?.files?.[0]
  if (!file || !versionInput.value.trim()) return
  uploading.value = true
  const ok = await upload(file, versionInput.value.trim())
  if (ok) {
    versionInput.value = ''
    if (fileInput.value) fileInput.value.value = ''
  }
  uploading.value = false
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold">
        Firmware
      </h1>
      <UButton
        to="/admin"
        variant="ghost"
        size="sm"
      >
        Back to Admin
      </UButton>
    </div>

    <UCard class="mb-6">
      <template #header>
        <h3 class="font-medium">
          Upload New Version
        </h3>
      </template>

      <div class="flex flex-wrap gap-4 items-end">
        <UFormGroup label="Version (semver)">
          <UInput
            v-model="versionInput"
            placeholder="1.2.3"
            class="w-36"
          />
        </UFormGroup>

        <UFormGroup label="Binary (.bin file)">
          <input
            ref="fileInput"
            type="file"
            accept=".bin"
            class="text-sm text-gray-600"
          >
        </UFormGroup>

        <UButton
          :loading="uploading"
          :disabled="!versionInput || uploading"
          @click="handleUpload"
        >
          Upload
        </UButton>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="font-medium">
            Versions
          </h3>
          <UButton
            icon="i-lucide-refresh-cw"
            variant="ghost"
            size="xs"
            :loading="loading"
            @click="fetchVersions"
          />
        </div>
      </template>

      <p
        v-if="!loading && !versions.length"
        class="text-sm text-gray-500"
      >
        No firmware versions uploaded yet.
      </p>

      <table
        v-else
        class="w-full text-sm"
      >
        <thead>
          <tr class="text-left text-gray-500 border-b border-gray-200 dark:border-gray-700">
            <th class="pb-2 font-medium">
              Version
            </th>
            <th class="pb-2 font-medium">
              File
            </th>
            <th class="pb-2 font-medium">
              Uploaded
            </th>
            <th class="pb-2 font-medium">
              Status
            </th>
            <th class="pb-2" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="v in versions"
            :key="v.id"
            class="border-b border-gray-100 dark:border-gray-800 last:border-0"
          >
            <td class="py-2 font-mono font-medium">
              {{ v.version }}
            </td>
            <td class="py-2 text-gray-500">
              {{ v.fileName }}
            </td>
            <td class="py-2 text-gray-500">
              {{ new Date(v.createdAt).toLocaleDateString() }}
            </td>
            <td class="py-2">
              <UBadge
                :color="v.isActive ? 'green' : 'gray'"
                variant="soft"
              >
                {{ v.isActive ? 'Active' : 'Inactive' }}
              </UBadge>
            </td>
            <td class="py-2">
              <div class="flex gap-2 justify-end">
                <UButton
                  v-if="!v.isActive"
                  size="xs"
                  @click="activate(v.id)"
                >
                  Activate
                </UButton>
                <UButton
                  v-if="!v.isActive"
                  size="xs"
                  color="red"
                  variant="ghost"
                  @click="deleteVersion(v.id)"
                >
                  Delete
                </UButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </UCard>
  </div>
</template>
