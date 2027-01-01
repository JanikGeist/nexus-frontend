<script setup lang="ts">
import { apiErrorMessage } from "~/utils/apiError";
import {
  listGrantedShares,
  listOwnedShares,
  listOwnedLinks,
  getShareAccessToken,
  getShareAccessTokens,
  revokeShare,
  updateLink,
  revokeLink,
} from "~/composables/useSharing";
import type {
  AccessTokenResponse,
  Share,
  PublicLink,
  SharePermissions,
} from "~/composables/sharing.types";

// ── Tab state ─────────────────────────────────────────────────────────────────

const activeTab = ref<"mine" | "shared" | "myshares">("mine");

// ── Shared With Me ────────────────────────────────────────────────────────────

const toast = useToast();
const grants = ref<Share[]>([]);
const grantsLoading = ref(false);

interface GrantEntry {
  share: Share;
  name: string | null;
  nameLoading: boolean;
  ownerUsername: string | null;
}

const grantEntries = ref<GrantEntry[]>([]);

/** Requests in flight at once while a list fills in its names. */
const NAME_LOOKUPS = 4;

async function loadGrants() {
  grantsLoading.value = true;
  try {
    grants.value = await listGrantedShares();
    grantEntries.value = grants.value.map((s) => ({
      share: s,
      name: null,
      nameLoading: true,
      ownerUsername: null,
    }));
  } catch (err: unknown) {
    toast.add({
      title: "Failed to load shared items",
      description: apiErrorMessage(err),
      color: "error",
    });
    return;
  } finally {
    grantsLoading.value = false;
  }
  await loadGrantNames();
}

// The names come from nexus-files (one request per entry, with that entry's
// access token, which one batch request to nexus-sharing hands out for all of
// them) and the owners from nexus-user (one request per distinct owner, not
// per entry).
async function loadGrantNames() {
  const entries = grantEntries.value;
  // Only files and folders have a name here and a token to read it with; a
  // room or trip share is listed without one.
  const named = (e: GrantEntry) =>
    e.share.resourceType === "file" || e.share.resourceType === "folder";
  let tokens = new Map<string, AccessTokenResponse>();
  try {
    tokens = await getShareAccessTokens(
      entries.filter(named).map((e) => ({
        resourceType: e.share.resourceType,
        resourceId: e.share.resourceId,
      })),
    );
  } catch {
    /* every entry then shows without a name */
  }

  const owners = new Map<string, Promise<string | null>>();
  function ownerName(userId: string): Promise<string | null> {
    let name = owners.get(userId);
    if (!name) {
      // Best-effort, uses the session JWT.
      name = $fetch<{ username: string }>(`/api/user/users/${userId}`)
        .then((o) => o.username)
        .catch(() => null);
      owners.set(userId, name);
    }
    return name;
  }

  await mapLimit(entries, NAME_LOOKUPS, async (entry, index) => {
    const token = tokens.get(
      `${entry.share.resourceType}:${entry.share.resourceId}`,
    );
    let name: string | null = null;
    if (token) {
      const headers = { "X-Share-Access-Token": token.accessToken };
      try {
        if (entry.share.resourceType === "file") {
          const file = await $fetch<{ filename: string }>(
            `/api/files/shared/user/files/${entry.share.resourceId}`,
            { headers },
          );
          name = file.filename;
        } else {
          const folder = await $fetch<{ name: string }>(
            `/api/files/shared/user/folders/${entry.share.resourceId}`,
            { headers },
          );
          name = folder.name;
        }
      } catch {
        /* shown without a name */
      }
    }
    const ownerUsername = name
      ? await ownerName(entry.share.ownerUserId)
      : null;
    grantEntries.value[index] = {
      ...entry,
      name,
      nameLoading: false,
      ownerUsername,
    };
  });
}

watch(activeTab, (tab) => {
  if (tab === "shared" && grants.value.length === 0 && !grantsLoading.value) {
    loadGrants();
  }
  if (
    tab === "myshares" &&
    resourceGroups.value.length === 0 &&
    !ownedLoading.value
  ) {
    loadOwnedShares();
  }
});

// ── Open shared item ──────────────────────────────────────────────────────────

const openShareId = ref<string | null>(null);
const openShareToken = ref("");
const openShareType = ref<"file" | "folder">("file");
const openShareName = ref("");
const openShareLoading = ref<string | null>(null);
const openSharePermissions = ref<SharePermissions | null>(null);

const openFileInfo = ref<{
  filename: string;
  contentType: string;
  sizeBytes: string;
} | null>(null);
const openFileDownloading = ref(false);

async function openShare(entry: GrantEntry) {
  openShareLoading.value = entry.share.id;
  try {
    const tokenResp = await getShareAccessToken(
      entry.share.resourceType,
      entry.share.resourceId,
    );
    openShareToken.value = tokenResp.accessToken;
    openShareType.value = entry.share.resourceType as "file" | "folder";
    openShareName.value = entry.name ?? entry.share.resourceId;
    openShareId.value = entry.share.resourceId;
    openSharePermissions.value = tokenResp.permissions;
    openFileInfo.value = null;
    if (entry.share.resourceType === "file") {
      openFileInfo.value = await $fetch(
        `/api/files/shared/user/files/${entry.share.resourceId}`,
        {
          headers: { "X-Share-Access-Token": tokenResp.accessToken },
        },
      );
    }
  } catch (err: unknown) {
    toast.add({
      title: "Cannot open shared item",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    openShareLoading.value = null;
  }
}

function closeSharedView() {
  openShareId.value = null;
  openFileInfo.value = null;
  openSharePermissions.value = null;
}

async function downloadSharedFile(
  resourceId: string,
  filename: string,
  accessToken: string,
) {
  openFileDownloading.value = true;
  try {
    const res = await fetch(
      `/api/files/shared/user/files/${resourceId}/content`,
      {
        headers: { "X-Share-Access-Token": accessToken },
      },
    );
    if (!res.ok) throw new Error(`Download failed: ${res.status}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err: unknown) {
    toast.add({
      title: "Download failed",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    openFileDownloading.value = false;
  }
}

type PermHolder = {
  permWrite: boolean;
  permModify: boolean;
  permDelete: boolean;
};

function permissionLabels(item: PermHolder): string[] {
  const labels: string[] = ["Read"];
  if (item.permWrite) labels.push("Write");
  if (item.permModify) labels.push("Modify");
  if (item.permDelete) labels.push("Delete");
  return labels;
}

// ── Notification channels ─────────────────────────────────────────────────────

const { data: channelOptions } = await useAsyncData(
  "notification-channels",
  () =>
    $fetch<{ channel: string; label: string }[]>("/api/notifications/channels"),
  { default: () => [] },
);

// ── My Shares — grouped by resource ──────────────────────────────────────────

interface ResourceGroup {
  resourceId: string;
  resourceType: "file" | "folder";
  name: string | null;
  nameLoading: boolean;
  contentType?: string;
  /** The thumbnail 404'd (no thumbnail for this file): show the icon. */
  thumbFailed?: boolean;
  shares: Share[];
  links: PublicLink[];
}

const resourceGroups = ref<ResourceGroup[]>([]);
const ownedLoading = ref(false);

async function loadOwnedShares() {
  ownedLoading.value = true;
  try {
    const [shares, links] = await Promise.all([
      listOwnedShares(),
      listOwnedLinks(),
    ]);
    const activeShares = shares.filter((s) => s.revokedAt === null);
    const activeLinks = links.filter((l) => l.revokedAt === null);

    // Build groups keyed by resourceType + resourceId
    const groupMap = new Map<string, ResourceGroup>();
    for (const share of activeShares) {
      const key = `${share.resourceType}:${share.resourceId}`;
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          resourceId: share.resourceId,
          resourceType: share.resourceType as "file" | "folder",
          name: null,
          nameLoading: true,
          shares: [],
          links: [],
        });
      }
      groupMap.get(key)!.shares.push(share);
    }
    for (const link of activeLinks) {
      const key = `${link.resourceType}:${link.resourceId}`;
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          resourceId: link.resourceId,
          resourceType: link.resourceType as "file" | "folder",
          name: null,
          nameLoading: true,
          shares: [],
          links: [],
        });
      }
      groupMap.get(key)!.links.push(link);
    }

    resourceGroups.value = [...groupMap.values()];

    // Fetch resource name once per group, a few at a time
    void mapLimit(resourceGroups.value, NAME_LOOKUPS, (_, i) =>
      fetchGroupName(i),
    );
  } catch (err: unknown) {
    toast.add({
      title: "Failed to load shares",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    ownedLoading.value = false;
  }
}

async function fetchGroupName(index: number) {
  const group = resourceGroups.value[index];
  if (!group) return;
  try {
    let name: string;
    let contentType: string | undefined;
    if (group.resourceType === "file") {
      const file = await $fetch<{ filename: string; contentType: string }>(
        `/api/files/files/${group.resourceId}`,
      );
      name = file.filename;
      contentType = file.contentType;
    } else {
      const folder = await $fetch<{ name: string }>(
        `/api/files/folders/${group.resourceId}`,
      );
      name = folder.name;
    }
    resourceGroups.value[index] = {
      ...resourceGroups.value[index]!,
      name,
      nameLoading: false,
      contentType,
    };
  } catch {
    resourceGroups.value[index] = {
      ...resourceGroups.value[index]!,
      name: null,
      nameLoading: false,
    };
  }
}

async function handleUpdateLink(
  link: PublicLink,
  patch: Partial<{
    write: boolean;
    delete: boolean;
    modify: boolean;
    notifyOnUpload: boolean;
    notifyOnDelete: boolean;
    notifyOnModify: boolean;
    message: string | null;
  }>,
) {
  try {
    const updated = await updateLink(link.id, patch);
    for (const group of resourceGroups.value) {
      const idx = group.links.findIndex((l) => l.id === link.id);
      if (idx !== -1) {
        group.links[idx] = updated;
        break;
      }
    }
  } catch (err: unknown) {
    toast.add({
      title: "Update failed",
      description: apiErrorMessage(err),
      color: "error",
    });
    await loadOwnedShares();
  }
}

const revokingShareId = ref<string | null>(null);
const revokingLinkId = ref<string | null>(null);

// ── Public link message editing (popup) ─────────────────────────────────────
const messageModalOpen = ref(false);
// Both modals carry the TipTap editor and are lazy chunks, mounted on their
// first open and kept afterwards so they can animate closed.
const messageModalMounted = ref(false);
watch(messageModalOpen, (open) => {
  if (open) messageModalMounted.value = true;
});
const messageModalLink = ref<PublicLink | null>(null);
const messageSaving = ref(false);

function openMessageModal(link: PublicLink) {
  messageModalLink.value = link;
  messageModalOpen.value = true;
}

async function saveLinkMessage(html: string) {
  const link = messageModalLink.value;
  if (!link) return;
  messageSaving.value = true;
  try {
    const updated = await updateLink(link.id, { message: html.trim() || null });
    for (const group of resourceGroups.value) {
      const idx = group.links.findIndex((l) => l.id === link.id);
      if (idx !== -1) {
        group.links[idx] = updated;
        break;
      }
    }
    toast.add({ title: "Message saved", color: "success" });
    messageModalOpen.value = false;
  } catch (err: unknown) {
    toast.add({
      title: "Update failed",
      description: apiErrorMessage(err),
      color: "error",
    });
  } finally {
    messageSaving.value = false;
  }
}

// ── Share edit modal ──────────────────────────────────────────────────────────

const editingShare = ref<Share | null>(null);
const editModalOpen = ref(false);
const editModalMounted = ref(false);
watch(editModalOpen, (open) => {
  if (open) editModalMounted.value = true;
});

function openEditModal(share: Share) {
  editingShare.value = share;
  editModalOpen.value = true;
}

function onShareUpdated(updated: Share) {
  for (const group of resourceGroups.value) {
    const idx = group.shares.findIndex((s) => s.id === updated.id);
    if (idx !== -1) {
      group.shares[idx] = updated;
      break;
    }
  }
  if (editingShare.value?.id === updated.id) {
    editingShare.value = updated;
  }
}

async function handleRevokeShare(share: Share) {
  revokingShareId.value = null;
  try {
    await revokeShare(share.id);
    toast.add({ title: "Share revoked", color: "success" });
    await loadOwnedShares();
  } catch (err: unknown) {
    toast.add({
      title: "Revoke failed",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

async function handleRevokeLink(link: PublicLink) {
  revokingLinkId.value = null;
  try {
    await revokeLink(link.id);
    toast.add({ title: "Link revoked", color: "success" });
    await loadOwnedShares();
  } catch (err: unknown) {
    toast.add({
      title: "Revoke failed",
      description: apiErrorMessage(err),
      color: "error",
    });
  }
}

function publicLinkUrl(link: PublicLink): string {
  const base = import.meta.client ? window.location.origin : "";
  return `${base}/share/${link.token}`;
}

const copiedLinkId = ref<string | null>(null);
async function copyLink(link: PublicLink) {
  await navigator.clipboard.writeText(publicLinkUrl(link));
  copiedLinkId.value = link.id;
  setTimeout(() => {
    copiedLinkId.value = null;
  }, 2000);
}

const canNativeShare = import.meta.client && !!navigator.share;

interface SharingLink {
  id: string;
  message: string;
}
const sharingLink = ref<SharingLink | null>(null);

function openShareCompose(link: PublicLink, name: string | null) {
  const label = name ?? "a file";
  const url = publicLinkUrl(link);
  sharingLink.value = {
    id: link.id,
    message: `Check out "${label}" on NexusOfConstructs: ${url}`,
  };
}

function confirmNativeShare(link: PublicLink, name: string | null) {
  if (!sharingLink.value) return;
  navigator
    .share({
      title: name ?? undefined,
      text: sharingLink.value.message,
      url: publicLinkUrl(link),
    })
    .catch(() => {});
  sharingLink.value = null;
}

// ── Expiry helpers ─────────────────────────────────────────────────────────────

function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  return new Date(expiresAt) < new Date();
}
</script>

<template>
  <div>
    <h1 class="text-2xl font-bold mb-6">Files</h1>

    <!-- Tabs -->
    <div class="flex border-b border-gray-200 dark:border-gray-700 mb-6">
      <button
        class="px-4 py-2 text-sm font-medium border-b-2 transition-colors"
        :class="
          activeTab === 'mine'
            ? 'border-primary-500 text-primary-600 dark:text-primary-400'
            : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
        "
        @click="activeTab = 'mine'"
      >
        <UIcon name="i-lucide-hard-drive" class="w-4 h-4 inline mr-1.5" />
        My Files
      </button>
      <button
        class="px-4 py-2 text-sm font-medium border-b-2 transition-colors"
        :class="
          activeTab === 'shared'
            ? 'border-primary-500 text-primary-600 dark:text-primary-400'
            : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
        "
        @click="activeTab = 'shared'"
      >
        <UIcon name="i-lucide-share-2" class="w-4 h-4 inline mr-1.5" />
        Shared With Me
      </button>
      <button
        class="px-4 py-2 text-sm font-medium border-b-2 transition-colors"
        :class="
          activeTab === 'myshares'
            ? 'border-primary-500 text-primary-600 dark:text-primary-400'
            : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
        "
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
          <UButton
            variant="ghost"
            icon="i-lucide-arrow-left"
            size="sm"
            @click="closeSharedView"
          >
            Back to shared items
          </UButton>
          <span class="text-sm text-gray-500">{{ openShareName }}</span>
        </div>
        <FilesSharedFolderBrowser
          :root-folder-id="openShareId"
          :access-token="openShareToken"
          mode="user"
          :permissions="openSharePermissions"
          :refresh-access-token="
            () =>
              getShareAccessToken(openShareType, openShareId!).then(
                (r) => r.accessToken,
              )
          "
        />
      </div>

      <!-- Shared file info panel -->
      <div
        v-else-if="openShareId && openShareType === 'file' && openFileInfo"
        class="max-w-lg"
      >
        <div class="flex items-center gap-2 mb-4">
          <UButton
            variant="ghost"
            icon="i-lucide-arrow-left"
            size="sm"
            @click="closeSharedView"
          >
            Back to shared items
          </UButton>
        </div>
        <UCard>
          <template #header>
            <div class="flex items-center gap-3">
              <UIcon name="i-lucide-file" class="w-8 h-8 text-gray-400" />
              <div>
                <p class="font-medium">{{ openFileInfo.filename }}</p>
                <p class="text-xs text-gray-400">
                  {{ openFileInfo.contentType }}
                </p>
              </div>
            </div>
          </template>
          <template #footer>
            <div class="flex justify-end">
              <UButton
                icon="i-lucide-download"
                :loading="openFileDownloading"
                @click="
                  downloadSharedFile(
                    openShareId!,
                    openFileInfo.filename,
                    openShareToken,
                  )
                "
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
          <UIcon
            name="i-lucide-loader-circle"
            class="w-6 h-6 animate-spin text-gray-400"
          />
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
                :name="
                  entry.share.resourceType === 'folder'
                    ? 'i-lucide-folder'
                    : 'i-lucide-file'
                "
                :class="
                  entry.share.resourceType === 'folder'
                    ? 'text-yellow-400'
                    : 'text-gray-400'
                "
                class="w-6 h-6 flex-shrink-0"
              />
              <div class="flex-1 min-w-0">
                <p
                  v-if="entry.nameLoading"
                  class="h-4 w-40 bg-gray-200 dark:bg-gray-700 animate-pulse rounded"
                />
                <p v-else class="text-sm font-medium truncate">
                  {{
                    entry.name ??
                    `${entry.share.resourceType} (${entry.share.resourceId.slice(0, 8)}…)`
                  }}
                </p>
                <p
                  v-if="entry.ownerUsername"
                  class="text-xs text-gray-400 mt-0.5"
                >
                  Shared by {{ entry.ownerUsername }}
                </p>
                <div class="flex gap-1 mt-0.5 flex-wrap">
                  <span
                    v-for="perm in permissionLabels(entry.share)"
                    :key="perm"
                    class="text-xs bg-gray-100 dark:bg-gray-800 text-gray-500 px-1.5 py-0.5 rounded"
                    >{{ perm }}</span
                  >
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
        <UIcon
          name="i-lucide-loader-circle"
          class="w-6 h-6 animate-spin text-gray-400"
        />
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
              <div
                class="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded overflow-hidden"
              >
                <img
                  v-if="
                    group.contentType?.startsWith('image/') &&
                    !group.nameLoading &&
                    !group.thumbFailed
                  "
                  :src="`/api/files/files/${group.resourceId}/thumbnail?width=64&height=64`"
                  width="32"
                  height="32"
                  loading="lazy"
                  class="w-full h-full object-cover rounded"
                  :alt="group.name ?? ''"
                  @error="group.thumbFailed = true"
                />
                <UIcon
                  v-else
                  :name="
                    group.resourceType === 'folder'
                      ? 'i-lucide-folder'
                      : 'i-lucide-file'
                  "
                  :class="
                    group.resourceType === 'folder'
                      ? 'text-yellow-400'
                      : 'text-gray-400'
                  "
                  class="w-5 h-5"
                />
              </div>
              <div class="flex-1 min-w-0">
                <p
                  v-if="group.nameLoading"
                  class="h-4 w-40 bg-gray-200 dark:bg-gray-700 animate-pulse rounded"
                />
                <p v-else class="text-sm font-semibold truncate">
                  {{
                    group.name ??
                    `${group.resourceType} (${group.resourceId.slice(0, 8)}…)`
                  }}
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
            <li v-for="share in group.shares" :key="share.id" class="py-2.5">
              <!-- Revoke confirmation -->
              <div
                v-if="revokingShareId === share.id"
                class="flex items-center justify-between gap-2"
              >
                <p class="text-sm text-gray-600 dark:text-gray-400">
                  Remove access for
                  <strong>{{
                    share.granteeUsername || share.granteeUserId
                  }}</strong
                  >?
                </p>
                <div class="flex gap-2 flex-shrink-0">
                  <UButton
                    size="xs"
                    color="error"
                    @click="handleRevokeShare(share)"
                    >Remove</UButton
                  >
                  <UButton
                    size="xs"
                    variant="ghost"
                    @click="revokingShareId = null"
                    >Cancel</UButton
                  >
                </div>
              </div>

              <!-- Compact row -->
              <div v-else class="flex items-center gap-3">
                <UAvatar
                  size="xs"
                  :alt="share.granteeUsername || share.granteeUserId"
                />
                <div class="flex-1 min-w-0">
                  <p class="text-sm truncate">
                    {{ share.granteeUsername || share.granteeUserId }}
                  </p>
                  <div class="flex items-center gap-1.5 flex-wrap mt-0.5">
                    <UBadge size="xs" variant="subtle" color="success"
                      >Read</UBadge
                    >
                    <UBadge
                      v-if="share.permWrite"
                      size="xs"
                      variant="subtle"
                      color="info"
                      >Write</UBadge
                    >
                    <UBadge
                      v-if="share.permModify"
                      size="xs"
                      variant="subtle"
                      color="info"
                      >Modify</UBadge
                    >
                    <UBadge
                      v-if="share.permDelete"
                      size="xs"
                      variant="subtle"
                      color="error"
                      >Delete</UBadge
                    >
                    <span
                      v-if="share.expiresAt"
                      class="text-xs flex items-center gap-0.5"
                      :class="
                        isExpired(share.expiresAt)
                          ? 'text-red-500 font-medium'
                          : 'text-amber-500'
                      "
                    >
                      <UIcon name="i-lucide-clock" class="w-3 h-3" />
                      {{
                        isExpired(share.expiresAt)
                          ? "Expired"
                          : new Date(share.expiresAt).toLocaleDateString()
                      }}
                    </span>
                    <UIcon
                      v-if="
                        share.notifyOnUpload ||
                        share.notifyOnDelete ||
                        share.notifyOnModify
                      "
                      name="i-lucide-bell"
                      class="w-3 h-3 text-gray-400"
                      title="Notifications enabled"
                    />
                  </div>
                </div>
                <UButton
                  size="xs"
                  variant="ghost"
                  icon="i-lucide-settings-2"
                  title="Edit share"
                  @click="openEditModal(share)"
                />
                <UButton
                  size="xs"
                  variant="ghost"
                  color="error"
                  icon="i-lucide-x"
                  title="Revoke share"
                  @click="revokingShareId = share.id"
                />
              </div>
            </li>

            <!-- Link rows -->
            <li v-for="link in group.links" :key="link.id" class="py-3">
              <!-- Revoke confirmation -->
              <div
                v-if="revokingLinkId === link.id"
                class="flex items-center justify-between gap-2"
              >
                <p class="text-sm text-gray-600 dark:text-gray-400">
                  Revoke this public link?
                </p>
                <div class="flex gap-2 flex-shrink-0">
                  <UButton
                    size="xs"
                    color="error"
                    @click="handleRevokeLink(link)"
                    >Revoke</UButton
                  >
                  <UButton
                    size="xs"
                    variant="ghost"
                    @click="revokingLinkId = null"
                    >Cancel</UButton
                  >
                </div>
              </div>

              <!-- Normal state -->
              <div v-else>
                <div class="flex items-center gap-2 mb-2">
                  <UIcon
                    name="i-lucide-link"
                    class="w-4 h-4 text-gray-400 flex-shrink-0"
                  />
                  <UIcon
                    v-if="
                      link.notifyOnUpload ||
                      link.notifyOnDelete ||
                      link.notifyOnModify
                    "
                    name="i-lucide-bell"
                    class="w-3 h-3 text-gray-400 flex-shrink-0"
                    title="Notifications enabled"
                  />
                  <input
                    :value="publicLinkUrl(link)"
                    readonly
                    class="text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded px-2 py-0.5 font-mono truncate flex-1 min-w-0 outline-none"
                  />
                  <UButton
                    size="xs"
                    variant="outline"
                    :icon="
                      copiedLinkId === link.id
                        ? 'i-lucide-check'
                        : 'i-lucide-copy'
                    "
                    :color="copiedLinkId === link.id ? 'success' : 'neutral'"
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
                <div
                  v-if="canNativeShare && sharingLink?.id === link.id"
                  class="flex gap-2 mb-2"
                >
                  <UTextarea
                    v-model="sharingLink.message"
                    class="flex-1 text-xs"
                    :rows="2"
                    placeholder="Message"
                  />
                  <div class="flex flex-col gap-1">
                    <UButton
                      size="xs"
                      icon="i-lucide-send"
                      @click="confirmNativeShare(link, group.name)"
                    >
                      Send
                    </UButton>
                    <UButton
                      size="xs"
                      variant="ghost"
                      @click="sharingLink = null"
                    >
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
                    <span class="text-xs text-gray-600 dark:text-gray-400"
                      >Write</span
                    >
                    <USwitch
                      :model-value="link.permWrite"
                      size="xs"
                      @update:model-value="
                        handleUpdateLink(link, { write: $event })
                      "
                    />
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-600 dark:text-gray-400"
                      >Modify</span
                    >
                    <USwitch
                      :model-value="link.permModify"
                      size="xs"
                      @update:model-value="
                        handleUpdateLink(link, { modify: $event })
                      "
                    />
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-600 dark:text-gray-400"
                      >Delete</span
                    >
                    <USwitch
                      :model-value="link.permDelete"
                      size="xs"
                      @update:model-value="
                        handleUpdateLink(link, { delete: $event })
                      "
                    />
                  </div>
                  <div
                    class="pt-1 border-t border-gray-100 dark:border-gray-800 mt-1 space-y-1.5"
                  >
                    <p class="text-xs text-gray-400 font-medium">
                      Notify me when…
                    </p>
                    <div class="flex items-center justify-between">
                      <span class="text-xs text-gray-600 dark:text-gray-400"
                        >Files uploaded</span
                      >
                      <USwitch
                        :model-value="link.notifyOnUpload"
                        size="xs"
                        @update:model-value="
                          handleUpdateLink(link, { notifyOnUpload: $event })
                        "
                      />
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-xs text-gray-600 dark:text-gray-400"
                        >Items deleted</span
                      >
                      <USwitch
                        :model-value="link.notifyOnDelete"
                        size="xs"
                        @update:model-value="
                          handleUpdateLink(link, { notifyOnDelete: $event })
                        "
                      />
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-xs text-gray-600 dark:text-gray-400"
                        >Items renamed/moved</span
                      >
                      <USwitch
                        :model-value="link.notifyOnModify"
                        size="xs"
                        @update:model-value="
                          handleUpdateLink(link, { notifyOnModify: $event })
                        "
                      />
                    </div>
                  </div>
                  <div
                    class="pt-1 border-t border-gray-100 dark:border-gray-800 mt-1 space-y-1.5"
                  >
                    <div class="flex items-center justify-between">
                      <p class="text-xs text-gray-400 font-medium">Message</p>
                      <UButton
                        size="xs"
                        variant="ghost"
                        :icon="
                          link.message ? 'i-lucide-pencil' : 'i-lucide-plus'
                        "
                        @click="openMessageModal(link)"
                      >
                        {{ link.message ? "Edit" : "Add" }}
                      </UButton>
                    </div>
                    <!-- eslint-disable vue/no-v-html -- sanitized via sanitizeMessageHtml -->
                    <div
                      v-if="link.message"
                      class="message-render text-xs text-gray-600 dark:text-gray-300 rounded bg-gray-50 dark:bg-gray-800/50 px-2 py-1.5"
                      v-html="sanitizeMessageHtml(link.message)"
                    />
                    <!-- eslint-enable vue/no-v-html -->
                  </div>
                  <div
                    v-if="link.expiresAt"
                    class="flex items-center gap-0.5 text-xs pt-0.5"
                    :class="
                      isExpired(link.expiresAt)
                        ? 'text-red-500 font-medium'
                        : 'text-amber-500'
                    "
                  >
                    <UIcon name="i-lucide-clock" class="w-3 h-3" />
                    {{
                      isExpired(link.expiresAt)
                        ? "Expired"
                        : `Expires ${new Date(link.expiresAt).toLocaleDateString()}`
                    }}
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

    <LazyFilesShareEditModal
      v-if="editModalMounted"
      v-model:open="editModalOpen"
      :share="editingShare"
      :channel-options="channelOptions ?? []"
      @updated="onShareUpdated"
    />

    <LazyFilesShareMessageModal
      v-if="messageModalMounted"
      v-model:open="messageModalOpen"
      :initial="messageModalLink?.message ?? null"
      :saving="messageSaving"
      title="Link message"
      @save="saveLinkMessage"
    />
  </div>
</template>
