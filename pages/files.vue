<script setup lang="ts">
import {
  listGrantedShares,
  listOwnedShares,
  listOwnedLinks,
  getShareAccessToken,
  updateShare,
  revokeShare,
  updateLink,
  revokeLink,
  errorMessage,
} from '~/composables/useSharing'
import type { Share, PublicLink, SharePermissions } from '~/composables/sharing.types'

// ── Tab state ─────────────────────────────────────────────────────────────────

const activeTab = ref<'mine' | 'shared' | 'myshares'>('mine')

// ── Shared With Me ────────────────────────────────────────────────────────────

const toast = useToast()
const grants = ref<Share[]>([])
const grantsLoading = ref(false)

interface GrantEntry {
  share: Share
  name: string | null
  nameLoading: boolean
  ownerUsername: string | null
}

const grantEntries = ref<GrantEntry[]>([])

async function loadGrants() {
  grantsLoading.value = true
  try {
    grants.value = await listGrantedShares()
    grantEntries.value = grants.value.map(s => ({ share: s, name: null, nameLoading: true, ownerUsername: null }))
    for (let i = 0; i < grantEntries.value.length; i++) {
      loadGrantName(i)
    }
  }
  catch (err: unknown) {
    toast.add({ title: 'Failed to load shared items', description: errorMessage(err), color: 'error' })
  }
  finally {
    grantsLoading.value = false
  }
}

async function loadGrantName(index: number) {
  const entry = grantEntries.value[index]
  if (!entry) return
  try {
    const tokenResp = await getShareAccessToken(entry.share.resourceType, entry.share.resourceId)
    const headers = { 'X-Share-Access-Token': tokenResp.accessToken }
    let name: string | null = null
    if (entry.share.resourceType === 'file') {
      const file = await $fetch<{ filename: string }>(`/api/files/shared/files/${entry.share.resourceId}`, { headers })
      name = file.filename
    }
    else {
      const folder = await $fetch<{ name: string }>(`/api/files/shared/folders/${entry.share.resourceId}`, { headers })
      name = folder.name
    }
    // Fetch owner username (best-effort, uses session JWT)
    let ownerUsername: string | null = null
    try {
      const owner = await $fetch<{ username: string }>(`/api/user/users/${entry.share.ownerUserId}`)
      ownerUsername = owner.username
    }
    catch { /* non-critical */ }
    grantEntries.value[index] = { ...entry, name, nameLoading: false, ownerUsername }
  }
  catch {
    grantEntries.value[index] = { ...entry, name: null, nameLoading: false, ownerUsername: null }
  }
}

watch(activeTab, (tab) => {
  if (tab === 'shared' && grants.value.length === 0 && !grantsLoading.value) {
    loadGrants()
  }
  if (tab === 'myshares' && resourceGroups.value.length === 0 && !ownedLoading.value) {
    loadOwnedShares()
  }
})

// ── Open shared item ──────────────────────────────────────────────────────────

const openShareId = ref<string | null>(null)
const openShareToken = ref('')
const openShareType = ref<'file' | 'folder'>('file')
const openShareName = ref('')
const openShareLoading = ref<string | null>(null)
const openSharePermissions = ref<SharePermissions | null>(null)

const openFileInfo = ref<{ filename: string; contentType: string; sizeBytes: string } | null>(null)
const openFileDownloading = ref(false)

async function openShare(entry: GrantEntry) {
  openShareLoading.value = entry.share.id
  try {
    const tokenResp = await getShareAccessToken(entry.share.resourceType, entry.share.resourceId)
    openShareToken.value = tokenResp.accessToken
    openShareType.value = entry.share.resourceType as 'file' | 'folder'
    openShareName.value = entry.name ?? entry.share.resourceId
    openShareId.value = entry.share.resourceId
    openSharePermissions.value = tokenResp.permissions
    openFileInfo.value = null
    if (entry.share.resourceType === 'file') {
      openFileInfo.value = await $fetch(`/api/files/shared/files/${entry.share.resourceId}`, {
        headers: { 'X-Share-Access-Token': tokenResp.accessToken },
      })
    }
  }
  catch (err: unknown) {
    toast.add({ title: 'Cannot open shared item', description: errorMessage(err), color: 'error' })
  }
  finally {
    openShareLoading.value = null
  }
}

function closeSharedView() {
  openShareId.value = null
  openFileInfo.value = null
  openSharePermissions.value = null
}

async function downloadSharedFile(resourceId: string, filename: string, accessToken: string) {
  openFileDownloading.value = true
  try {
    const res = await fetch(`/api/files/shared/files/${resourceId}/content`, {
      headers: { 'X-Share-Access-Token': accessToken },
    })
    if (!res.ok) throw new Error(`Download failed: ${res.status}`)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }
  catch (err: unknown) {
    toast.add({ title: 'Download failed', description: errorMessage(err), color: 'error' })
  }
  finally {
    openFileDownloading.value = false
  }
}

type PermHolder = { permWrite: boolean; permModify: boolean; permDelete: boolean }

function permissionLabels(item: PermHolder): string[] {
  const labels: string[] = ['Read']
  if (item.permWrite) labels.push('Write')
  if (item.permModify) labels.push('Modify')
  if (item.permDelete) labels.push('Delete')
  return labels
}

// ── Notification channels (for My Shares rate limit inputs) ──────────────────

const periodOptions = [
  { label: 'per hour', value: 'hour' as const },
  { label: 'per day', value: 'day' as const },
]

function toMinutes(count: string, period: 'hour' | 'day'): number | null {
  const n = parseInt(count)
  if (isNaN(n) || n <= 0) return null
  return Math.max(1, Math.round((period === 'hour' ? 60 : 1440) / n))
}

function fromMinutes(minutes: number | null | undefined): { count: string; period: 'hour' | 'day' } {
  if (!minutes) return { count: '', period: 'day' }
  if (minutes <= 60 && 60 % minutes === 0) return { count: String(60 / minutes), period: 'hour' }
  return { count: String(Math.round(1440 / minutes)), period: 'day' }
}

// Buffered rate limit inputs per share+channel, keyed by `${shareId}:${channel}`
const shareLimitInputs = ref<Record<string, { count: string; period: 'hour' | 'day' }>>({})

function getLimitInput(share: Share, channel: string): { count: string; period: 'hour' | 'day' } {
  const key = `${share.id}:${channel}`
  if (!shareLimitInputs.value[key]) {
    shareLimitInputs.value[key] = fromMinutes(share.notifyRateLimits[channel])
  }
  return shareLimitInputs.value[key]!
}

function applyLimitChange(share: Share, channel: string) {
  const input = shareLimitInputs.value[`${share.id}:${channel}`]
  if (!input) return
  const minutes = toMinutes(input.count, input.period)
  handleUpdateShare(share, { notifyRateLimits: { ...share.notifyRateLimits, [channel]: minutes } })
}

const { data: channelOptions } = await useAsyncData(
  'notification-channels',
  () => $fetch<{ channel: string; label: string }[]>('/api/notifications/channels'),
  { default: () => [] },
)

// ── My Shares — grouped by resource ──────────────────────────────────────────

interface ResourceGroup {
  resourceId: string
  resourceType: 'file' | 'folder'
  name: string | null
  nameLoading: boolean
  contentType?: string
  shares: Share[]
  links: PublicLink[]
}

const resourceGroups = ref<ResourceGroup[]>([])
const ownedLoading = ref(false)

async function loadOwnedShares() {
  ownedLoading.value = true
  try {
    const [shares, links] = await Promise.all([listOwnedShares(), listOwnedLinks()])
    const activeShares = shares.filter(s => s.revokedAt === null)
    const activeLinks = links.filter(l => l.revokedAt === null)

    // Build groups keyed by resourceType + resourceId
    const groupMap = new Map<string, ResourceGroup>()
    for (const share of activeShares) {
      const key = `${share.resourceType}:${share.resourceId}`
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          resourceId: share.resourceId,
          resourceType: share.resourceType as 'file' | 'folder',
          name: null,
          nameLoading: true,
          shares: [],
          links: [],
        })
      }
      groupMap.get(key)!.shares.push(share)
    }
    for (const link of activeLinks) {
      const key = `${link.resourceType}:${link.resourceId}`
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          resourceId: link.resourceId,
          resourceType: link.resourceType as 'file' | 'folder',
          name: null,
          nameLoading: true,
          shares: [],
          links: [],
        })
      }
      groupMap.get(key)!.links.push(link)
    }

    resourceGroups.value = [...groupMap.values()]

    // Fetch resource name once per group
    for (let i = 0; i < resourceGroups.value.length; i++) {
      fetchGroupName(i)
    }
  }
  catch (err: unknown) {
    toast.add({ title: 'Failed to load shares', description: errorMessage(err), color: 'error' })
  }
  finally {
    ownedLoading.value = false
  }
}

async function fetchGroupName(index: number) {
  const group = resourceGroups.value[index]
  if (!group) return
  try {
    let name: string
    let contentType: string | undefined
    if (group.resourceType === 'file') {
      const file = await $fetch<{ filename: string; contentType: string }>(`/api/files/files/${group.resourceId}`)
      name = file.filename
      contentType = file.contentType
    }
    else {
      const folder = await $fetch<{ name: string }>(`/api/files/folders/${group.resourceId}`)
      name = folder.name
    }
    resourceGroups.value[index] = { ...resourceGroups.value[index]!, name, nameLoading: false, contentType }
  }
  catch {
    resourceGroups.value[index] = { ...resourceGroups.value[index]!, name: null, nameLoading: false }
  }
}

async function handleUpdateShare(share: Share, patch: Partial<{ write: boolean; delete: boolean; modify: boolean; notifyOnUpload: boolean; notifyOnDelete: boolean; notifyOnModify: boolean; notifyChannels: string[]; notifyRateLimits: Record<string, number | null> }>) {
  try {
    const updated = await updateShare(share.id, patch)
    for (const group of resourceGroups.value) {
      const idx = group.shares.findIndex(s => s.id === share.id)
      if (idx !== -1) { group.shares[idx] = updated; break }
    }
  }
  catch (err: unknown) {
    toast.add({ title: 'Update failed', description: errorMessage(err), color: 'error' })
    await loadOwnedShares()
  }
}

async function handleUpdateLink(link: PublicLink, patch: Partial<{ write: boolean; delete: boolean; modify: boolean }>) {
  try {
    const updated = await updateLink(link.id, patch)
    for (const group of resourceGroups.value) {
      const idx = group.links.findIndex(l => l.id === link.id)
      if (idx !== -1) { group.links[idx] = updated; break }
    }
  }
  catch (err: unknown) {
    toast.add({ title: 'Update failed', description: errorMessage(err), color: 'error' })
    await loadOwnedShares()
  }
}

const revokingShareId = ref<string | null>(null)
const revokingLinkId = ref<string | null>(null)

async function handleRevokeShare(share: Share) {
  revokingShareId.value = null
  try {
    await revokeShare(share.id)
    toast.add({ title: 'Share revoked', color: 'success' })
    await loadOwnedShares()
  }
  catch (err: unknown) {
    toast.add({ title: 'Revoke failed', description: errorMessage(err), color: 'error' })
  }
}

async function handleRevokeLink(link: PublicLink) {
  revokingLinkId.value = null
  try {
    await revokeLink(link.id)
    toast.add({ title: 'Link revoked', color: 'success' })
    await loadOwnedShares()
  }
  catch (err: unknown) {
    toast.add({ title: 'Revoke failed', description: errorMessage(err), color: 'error' })
  }
}

function publicLinkUrl(link: PublicLink): string {
  const base = import.meta.client ? window.location.origin : ''
  return `${base}/share/${link.token}`
}

const copiedLinkId = ref<string | null>(null)
async function copyLink(link: PublicLink) {
  await navigator.clipboard.writeText(publicLinkUrl(link))
  copiedLinkId.value = link.id
  setTimeout(() => { copiedLinkId.value = null }, 2000)
}

const canNativeShare = import.meta.client && !!navigator.share

interface SharingLink { id: string, message: string }
const sharingLink = ref<SharingLink | null>(null)

function openShareCompose(link: PublicLink, name: string | null) {
  const label = name ?? 'a file'
  const url = publicLinkUrl(link)
  sharingLink.value = {
    id: link.id,
    message: `Check out "${label}" on NexusOfConstructs: ${url}`,
  }
}

function confirmNativeShare(link: PublicLink, name: string | null) {
  if (!sharingLink.value) return
  navigator.share({
    title: name ?? undefined,
    text: sharingLink.value.message,
    url: publicLinkUrl(link),
  }).catch(() => {})
  sharingLink.value = null
}

// ── Expiry helpers ─────────────────────────────────────────────────────────────

function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false
  return new Date(expiresAt) < new Date()
}
</script>

<template>
  <div>
    <h1 class="text-2xl font-bold mb-6">
      Files
    </h1>

    <!-- Tabs -->
    <div class="flex border-b border-gray-200 dark:border-gray-700 mb-6">
      <button
        class="px-4 py-2 text-sm font-medium border-b-2 transition-colors"
        :class="activeTab === 'mine'
          ? 'border-primary-500 text-primary-600 dark:text-primary-400'
          : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'"
        @click="activeTab = 'mine'"
      >
        <UIcon name="i-lucide-hard-drive" class="w-4 h-4 inline mr-1.5" />
        My Files
      </button>
      <button
        class="px-4 py-2 text-sm font-medium border-b-2 transition-colors"
        :class="activeTab === 'shared'
          ? 'border-primary-500 text-primary-600 dark:text-primary-400'
          : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'"
        @click="activeTab = 'shared'"
      >
        <UIcon name="i-lucide-share-2" class="w-4 h-4 inline mr-1.5" />
        Shared With Me
      </button>
      <button
        class="px-4 py-2 text-sm font-medium border-b-2 transition-colors"
        :class="activeTab === 'myshares'
          ? 'border-primary-500 text-primary-600 dark:text-primary-400'
          : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'"
        @click="activeTab = 'myshares'"
      >
        <UIcon name="i-lucide-users" class="w-4 h-4 inline mr-1.5" />
        My Shares
      </button>
    </div>

    <!-- My Files tab -->
    <div v-if="activeTab === 'mine'">
      <FilesFileBrowser mode="user" />
    </div>

    <!-- Shared With Me tab -->
    <div v-else-if="activeTab === 'shared'">
      <!-- Shared folder browser overlay -->
      <div v-if="openShareId && openShareType === 'folder'">
        <div class="flex items-center gap-2 mb-4">
          <UButton variant="ghost" icon="i-lucide-arrow-left" size="sm" @click="closeSharedView">
            Back to shared items
          </UButton>
          <span class="text-sm text-gray-500">{{ openShareName }}</span>
        </div>
        <FilesSharedFolderBrowser
          :root-folder-id="openShareId"
          :access-token="openShareToken"
          :permissions="openSharePermissions"
          :refresh-access-token="() => getShareAccessToken(openShareType, openShareId!).then(r => r.accessToken)"
        />
      </div>

      <!-- Shared file info panel -->
      <div v-else-if="openShareId && openShareType === 'file' && openFileInfo" class="max-w-lg">
        <div class="flex items-center gap-2 mb-4">
          <UButton variant="ghost" icon="i-lucide-arrow-left" size="sm" @click="closeSharedView">
            Back to shared items
          </UButton>
        </div>
        <UCard>
          <template #header>
            <div class="flex items-center gap-3">
              <UIcon name="i-lucide-file" class="w-8 h-8 text-gray-400" />
              <div>
                <p class="font-medium">{{ openFileInfo.filename }}</p>
                <p class="text-xs text-gray-400">{{ openFileInfo.contentType }}</p>
              </div>
            </div>
          </template>
          <template #footer>
            <div class="flex justify-end">
              <UButton
                icon="i-lucide-download"
                :loading="openFileDownloading"
                @click="downloadSharedFile(openShareId!, openFileInfo.filename, openShareToken)"
              >
                Download
              </UButton>
            </div>
          </template>
        </UCard>
      </div>

      <!-- Grants list -->
      <div v-else>
        <div v-if="grantsLoading" class="flex justify-center py-16">
          <UIcon name="i-lucide-loader-circle" class="w-6 h-6 animate-spin text-gray-400" />
        </div>

        <div
          v-else-if="grantEntries.length === 0"
          class="text-center text-gray-400 text-sm py-16 border border-dashed rounded-lg"
        >
          Nothing has been shared with you yet.
        </div>

        <div v-else class="space-y-2">
          <UCard
            v-for="entry in grantEntries"
            :key="entry.share.id"
            class="cursor-pointer hover:ring-1 hover:ring-primary-300 transition"
            @click="openShare(entry)"
          >
            <div class="flex items-center gap-3">
              <UIcon
                :name="entry.share.resourceType === 'folder' ? 'i-lucide-folder' : 'i-lucide-file'"
                :class="entry.share.resourceType === 'folder' ? 'text-yellow-400' : 'text-gray-400'"
                class="w-6 h-6 flex-shrink-0"
              />
              <div class="flex-1 min-w-0">
                <p v-if="entry.nameLoading" class="h-4 w-40 bg-gray-200 dark:bg-gray-700 animate-pulse rounded" />
                <p v-else class="text-sm font-medium truncate">
                  {{ entry.name ?? `${entry.share.resourceType} (${entry.share.resourceId.slice(0, 8)}…)` }}
                </p>
                <p v-if="entry.ownerUsername" class="text-xs text-gray-400 mt-0.5">
                  Shared by {{ entry.ownerUsername }}
                </p>
                <div class="flex gap-1 mt-0.5 flex-wrap">
                  <span
                    v-for="perm in permissionLabels(entry.share)"
                    :key="perm"
                    class="text-xs bg-gray-100 dark:bg-gray-800 text-gray-500 px-1.5 py-0.5 rounded"
                  >{{ perm }}</span>
                </div>
              </div>
              <UButton
                size="xs"
                variant="ghost"
                :loading="openShareLoading === entry.share.id"
                icon="i-lucide-external-link"
                @click.stop="openShare(entry)"
              />
            </div>
          </UCard>
        </div>

        <div class="mt-4 flex justify-end">
          <UButton
            variant="ghost"
            size="sm"
            icon="i-lucide-refresh-cw"
            :loading="grantsLoading"
            @click="loadGrants"
          >
            Refresh
          </UButton>
        </div>
      </div>
    </div>

    <!-- My Shares tab -->
    <div v-else-if="activeTab === 'myshares'">
      <div v-if="ownedLoading" class="flex justify-center py-16">
        <UIcon name="i-lucide-loader-circle" class="w-6 h-6 animate-spin text-gray-400" />
      </div>

      <div
        v-else-if="resourceGroups.length === 0"
        class="text-center text-gray-400 text-sm py-16 border border-dashed rounded-lg"
      >
        You haven't shared anything yet.
      </div>

      <div v-else class="space-y-4">
        <UCard
          v-for="group in resourceGroups"
          :key="`${group.resourceType}:${group.resourceId}`"
        >
          <!-- Group header: resource name + icon -->
          <template #header>
            <div class="flex items-center gap-3">
              <div class="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded overflow-hidden">
                <img
                  v-if="group.contentType?.startsWith('image/') && !group.nameLoading"
                  :src="`/api/files/files/${group.resourceId}/content`"
                  loading="lazy"
                  class="w-full h-full object-cover rounded"
                  :alt="group.name ?? ''"
                >
                <UIcon
                  v-else
                  :name="group.resourceType === 'folder' ? 'i-lucide-folder' : 'i-lucide-file'"
                  :class="group.resourceType === 'folder' ? 'text-yellow-400' : 'text-gray-400'"
                  class="w-5 h-5"
                />
              </div>
              <div class="flex-1 min-w-0">
                <p v-if="group.nameLoading" class="h-4 w-40 bg-gray-200 dark:bg-gray-700 animate-pulse rounded" />
                <p v-else class="text-sm font-semibold truncate">
                  {{ group.name ?? `${group.resourceType} (${group.resourceId.slice(0, 8)}…)` }}
                </p>
                <p class="text-xs text-gray-400 capitalize">
                  {{ group.resourceType }}
                </p>
              </div>
            </div>
          </template>

          <!-- Rows: user shares + public links -->
          <ul class="divide-y divide-gray-100 dark:divide-gray-800 -my-1">
            <!-- Share rows -->
            <li
              v-for="share in group.shares"
              :key="share.id"
              class="py-3"
            >
              <!-- Revoke confirmation -->
              <div v-if="revokingShareId === share.id" class="flex items-center justify-between gap-2">
                <p class="text-sm text-gray-600 dark:text-gray-400">
                  Remove access for <strong>{{ share.granteeUsername || share.granteeUserId }}</strong>?
                </p>
                <div class="flex gap-2 flex-shrink-0">
                  <UButton size="xs" color="error" @click="handleRevokeShare(share)">Remove</UButton>
                  <UButton size="xs" variant="ghost" @click="revokingShareId = null">Cancel</UButton>
                </div>
              </div>

              <!-- Normal state -->
              <div v-else>
                <div class="flex items-center gap-3 mb-2">
                  <UAvatar size="xs" :alt="share.granteeUsername || share.granteeUserId" />
                  <div class="flex-1 min-w-0">
                    <p class="text-sm truncate">{{ share.granteeUsername || share.granteeUserId }}</p>
                    <span
                      v-if="share.expiresAt"
                      class="text-xs flex items-center gap-0.5"
                      :class="isExpired(share.expiresAt) ? 'text-red-500 font-medium' : 'text-amber-500'"
                    >
                      <UIcon name="i-lucide-clock" class="w-3 h-3" />
                      {{ isExpired(share.expiresAt) ? 'Expired' : `Expires ${new Date(share.expiresAt).toLocaleDateString()}` }}
                    </span>
                  </div>
                  <UButton
                    size="xs"
                    variant="ghost"
                    color="error"
                    icon="i-lucide-x"
                    title="Revoke share"
                    @click="revokingShareId = share.id"
                  />
                </div>
                <div class="space-y-1.5 pl-1">
                  <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-500">Read</span>
                    <span class="text-xs text-gray-400 italic">always</span>
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-600 dark:text-gray-400">Write</span>
                    <USwitch :model-value="share.permWrite" size="xs" @update:model-value="handleUpdateShare(share, { write: $event })" />
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-600 dark:text-gray-400">Modify</span>
                    <USwitch :model-value="share.permModify" size="xs" @update:model-value="handleUpdateShare(share, { modify: $event })" />
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-600 dark:text-gray-400">Delete</span>
                    <USwitch :model-value="share.permDelete" size="xs" @update:model-value="handleUpdateShare(share, { delete: $event })" />
                  </div>
                  <div class="pt-1.5 mt-1 border-t border-gray-100 dark:border-gray-800 space-y-1">
                    <p class="text-xs text-gray-400">Notify me when…</p>
                    <div class="flex items-center justify-between">
                      <span class="text-xs text-gray-600 dark:text-gray-400">Upload</span>
                      <USwitch :model-value="share.notifyOnUpload" size="xs" @update:model-value="handleUpdateShare(share, { notifyOnUpload: $event })" />
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-xs text-gray-600 dark:text-gray-400">Delete</span>
                      <USwitch :model-value="share.notifyOnDelete" size="xs" @update:model-value="handleUpdateShare(share, { notifyOnDelete: $event })" />
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-xs text-gray-600 dark:text-gray-400">Modify</span>
                      <USwitch :model-value="share.notifyOnModify" size="xs" @update:model-value="handleUpdateShare(share, { notifyOnModify: $event })" />
                    </div>
                    <div v-if="share.notifyChannels.length" class="pt-1 space-y-1">
                      <p class="text-xs text-gray-400">Rate limit per channel</p>
                      <div
                        v-for="ch in channelOptions.filter(c => share.notifyChannels.includes(c.channel))"
                        :key="ch.channel"
                        class="flex items-center gap-1"
                      >
                        <span class="text-xs text-gray-500 w-14 flex-shrink-0">{{ ch.label }}</span>
                        <span class="text-xs text-gray-400">Max</span>
                        <UInput
                          :model-value="getLimitInput(share, ch.channel).count"
                          type="number"
                          min="1"
                          placeholder="∞"
                          size="xs"
                          class="w-14"
                          @update:model-value="(v) => { getLimitInput(share, ch.channel).count = String(v) }"
                          @blur="applyLimitChange(share, ch.channel)"
                        />
                        <USelect
                          :model-value="getLimitInput(share, ch.channel).period"
                          :options="periodOptions"
                          option-attribute="label"
                          value-attribute="value"
                          size="xs"
                          class="w-24"
                          @update:model-value="(v: 'hour' | 'day') => { getLimitInput(share, ch.channel).period = v; applyLimitChange(share, ch.channel) }"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </li>

            <!-- Link rows -->
            <li
              v-for="link in group.links"
              :key="link.id"
              class="py-3"
            >
              <!-- Revoke confirmation -->
              <div v-if="revokingLinkId === link.id" class="flex items-center justify-between gap-2">
                <p class="text-sm text-gray-600 dark:text-gray-400">
                  Revoke this public link?
                </p>
                <div class="flex gap-2 flex-shrink-0">
                  <UButton size="xs" color="error" @click="handleRevokeLink(link)">Revoke</UButton>
                  <UButton size="xs" variant="ghost" @click="revokingLinkId = null">Cancel</UButton>
                </div>
              </div>

              <!-- Normal state -->
              <div v-else>
                <div class="flex items-center gap-2 mb-2">
                  <UIcon name="i-lucide-link" class="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <input
                    :value="publicLinkUrl(link)"
                    readonly
                    class="text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded px-2 py-0.5 font-mono truncate flex-1 min-w-0 outline-none"
                  >
                  <UButton
                    size="xs"
                    variant="outline"
                    :icon="copiedLinkId === link.id ? 'i-lucide-check' : 'i-lucide-copy'"
                    :color="copiedLinkId === link.id ? 'success' : 'default'"
                    @click="copyLink(link)"
                  />
                  <UButton
                    v-if="canNativeShare && sharingLink?.id !== link.id"
                    size="xs"
                    variant="outline"
                    icon="i-lucide-send"
                    title="Share via..."
                    @click="openShareCompose(link, group.name)"
                  />
                  <UButton
                    size="xs"
                    variant="ghost"
                    color="error"
                    icon="i-lucide-trash-2"
                    title="Revoke link"
                    @click="revokingLinkId = link.id"
                  />
                </div>

                <!-- Share compose row -->
                <div v-if="canNativeShare && sharingLink?.id === link.id" class="flex gap-2 mb-2">
                  <UTextarea
                    v-model="sharingLink.message"
                    class="flex-1 text-xs"
                    :rows="2"
                    placeholder="Message"
                  />
                  <div class="flex flex-col gap-1">
                    <UButton size="xs" icon="i-lucide-send" @click="confirmNativeShare(link, group.name)">
                      Send
                    </UButton>
                    <UButton size="xs" variant="ghost" @click="sharingLink = null">
                      Cancel
                    </UButton>
                  </div>
                </div>

                <div class="space-y-1.5 pl-1">
                  <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-500">Read</span>
                    <span class="text-xs text-gray-400 italic">always</span>
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-600 dark:text-gray-400">Write</span>
                    <USwitch :model-value="link.permWrite" size="xs" @update:model-value="handleUpdateLink(link, { write: $event })" />
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-600 dark:text-gray-400">Modify</span>
                    <USwitch :model-value="link.permModify" size="xs" @update:model-value="handleUpdateLink(link, { modify: $event })" />
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-600 dark:text-gray-400">Delete</span>
                    <USwitch :model-value="link.permDelete" size="xs" @update:model-value="handleUpdateLink(link, { delete: $event })" />
                  </div>
                  <div v-if="link.expiresAt" class="flex items-center gap-0.5 text-xs pt-0.5" :class="isExpired(link.expiresAt) ? 'text-red-500 font-medium' : 'text-amber-500'">
                    <UIcon name="i-lucide-clock" class="w-3 h-3" />
                    {{ isExpired(link.expiresAt) ? 'Expired' : `Expires ${new Date(link.expiresAt).toLocaleDateString()}` }}
                  </div>
                </div>
              </div>
            </li>
          </ul>
        </UCard>
      </div>

      <div class="mt-4 flex justify-end">
        <UButton
          variant="ghost"
          size="sm"
          icon="i-lucide-refresh-cw"
          :loading="ownedLoading"
          @click="loadOwnedShares"
        >
          Refresh
        </UButton>
      </div>
    </div>

  </div>
</template>
