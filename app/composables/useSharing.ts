import type { Share, PublicLink, AccessTokenResponse } from "./sharing.types";

// ── Shares ───────────────────────────────────────────────────────────────────

export interface SharePage {
  items: Share[];
  nextCursor: string | null;
}

export interface NotificationPrefs {
  notifyOnUpload?: boolean;
  notifyOnDelete?: boolean;
  notifyOnModify?: boolean;
  notifyChannels?: string[];
  notifyRateLimits?: Record<string, number | null>;
}

export async function createShare(
  resourceType: string,
  resourceId: string,
  granteeUsername: string,
  permissions: { write?: boolean; delete?: boolean; modify?: boolean },
  expiresAt?: string | null,
  notifyPrefs?: NotificationPrefs,
  message?: string | null,
): Promise<Share> {
  return $fetch<Share>("/api/sharing/shares", {
    method: "POST",
    body: {
      resourceType,
      resourceId,
      granteeUsername,
      ...permissions,
      ...(expiresAt !== undefined ? { expiresAt } : {}),
      ...notifyPrefs,
      ...(message ? { message } : {}),
    },
  });
}

export async function listShares(
  resourceType: string,
  resourceId: string,
): Promise<Share[]> {
  const page = await $fetch<SharePage>(
    `/api/sharing/shares?resourceType=${resourceType}&resourceId=${resourceId}`,
  );
  return page.items;
}

export async function listGrantedShares(): Promise<Share[]> {
  const page = await $fetch<SharePage>("/api/sharing/shares/granted");
  return page.items;
}

export async function listOwnedShares(): Promise<Share[]> {
  const page = await $fetch<SharePage>("/api/sharing/shares");
  return page.items;
}

export async function updateShare(
  id: string,
  patch: {
    write?: boolean;
    delete?: boolean;
    modify?: boolean;
    expiresAt?: string | null;
    message?: string | null;
  } & NotificationPrefs,
): Promise<Share> {
  return $fetch<Share>(`/api/sharing/shares/${id}`, {
    method: "PATCH",
    body: patch,
  });
}

export async function revokeShare(id: string): Promise<void> {
  await $fetch(`/api/sharing/shares/${id}`, { method: "DELETE" });
}

export async function getShareAccessToken(
  resourceType: string,
  resourceId: string,
): Promise<AccessTokenResponse> {
  return $fetch<AccessTokenResponse>("/api/sharing/shares/access-token", {
    method: "POST",
    body: { resourceType, resourceId },
  });
}

/**
 * Access tokens for many shared resources in one request (up to 200). A
 * resource not shared with the caller is missing from the answer.
 */
export async function getShareAccessTokens(
  resources: { resourceType: string; resourceId: string }[],
): Promise<Map<string, AccessTokenResponse>> {
  const tokens = new Map<string, AccessTokenResponse>();
  for (let i = 0; i < resources.length; i += 200) {
    const page = await $fetch<{ items: AccessTokenResponse[] }>(
      "/api/sharing/shares/access-tokens",
      { method: "POST", body: { resources: resources.slice(i, i + 200) } },
    );
    for (const t of page.items) {
      tokens.set(`${t.resourceType}:${t.resourceId}`, t);
    }
  }
  return tokens;
}

// ── Public links ─────────────────────────────────────────────────────────────

export interface LinkPage {
  items: PublicLink[];
  nextCursor: string | null;
}

export async function createLink(
  resourceType: string,
  resourceId: string,
  permissions: { write?: boolean; delete?: boolean; modify?: boolean },
  expiresAt?: string | null,
  notifyPrefs?: NotificationPrefs,
  message?: string | null,
): Promise<PublicLink> {
  return $fetch<PublicLink>("/api/sharing/links", {
    method: "POST",
    body: {
      resourceType,
      resourceId,
      ...permissions,
      ...(expiresAt !== undefined ? { expiresAt } : {}),
      ...notifyPrefs,
      ...(message ? { message } : {}),
    },
  });
}

export async function listLinks(
  resourceType: string,
  resourceId: string,
): Promise<PublicLink[]> {
  const page = await $fetch<LinkPage>(
    `/api/sharing/links?resourceType=${resourceType}&resourceId=${resourceId}`,
  );
  return page.items;
}

export async function listOwnedLinks(): Promise<PublicLink[]> {
  const page = await $fetch<LinkPage>("/api/sharing/links");
  return page.items;
}

export async function updateLink(
  id: string,
  patch: {
    write?: boolean;
    delete?: boolean;
    modify?: boolean;
    expiresAt?: string | null;
    message?: string | null;
    notifyOnUpload?: boolean;
    notifyOnDelete?: boolean;
    notifyOnModify?: boolean;
    notifyChannels?: string[];
    notifyRateLimits?: Record<string, number | null>;
  },
): Promise<PublicLink> {
  return $fetch<PublicLink>(`/api/sharing/links/${id}`, {
    method: "PATCH",
    body: patch,
  });
}

export async function revokeLink(id: string): Promise<void> {
  await $fetch(`/api/sharing/links/${id}`, { method: "DELETE" });
}

export async function resolvePublicLink(token: string): Promise<{
  resourceType: string;
  resourceId: string;
  message: string | null;
  expiresAt: string | null;
  permissions: {
    read: boolean;
    write: boolean;
    delete: boolean;
    modify: boolean;
  };
}> {
  return $fetch(`/api/sharing/public/${token}`);
}

export async function getPublicLinkAccessToken(
  token: string,
): Promise<AccessTokenResponse> {
  return $fetch<AccessTokenResponse>(
    `/api/sharing/public/${token}/access-token`,
    {
      method: "POST",
    },
  );
}
