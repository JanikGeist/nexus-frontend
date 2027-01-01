export interface SharePermissions {
  read: boolean;
  write: boolean;
  delete: boolean;
  modify: boolean;
}

export interface Share {
  id: string;
  resourceType: string;
  resourceId: string;
  ownerUserId: string;
  granteeUserId: string;
  granteeUsername: string;
  permRead: boolean;
  permWrite: boolean;
  permDelete: boolean;
  permModify: boolean;
  notifyOnUpload: boolean;
  notifyOnDelete: boolean;
  notifyOnModify: boolean;
  notifyChannels: string[];
  notifyRateLimits: Record<string, number | null>;
  message: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
}

export interface PublicLink {
  id: string;
  token: string;
  resourceType: string;
  resourceId: string;
  ownerUserId: string;
  permRead: boolean;
  permWrite: boolean;
  permDelete: boolean;
  permModify: boolean;
  notifyOnUpload: boolean;
  notifyOnDelete: boolean;
  notifyOnModify: boolean;
  notifyChannels: string[];
  notifyRateLimits: Record<string, number | null>;
  message: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
}

export interface AccessTokenResponse {
  accessToken: string;
  expiresIn: number;
  resourceType: string;
  resourceId: string;
  permissions: SharePermissions;
}
