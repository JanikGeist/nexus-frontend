// Data layer for the Connected AI page (nexus-mcp's page API, /api/mcp/*).
// Thin $fetch wrappers, same-origin cookie auth (no tokens): the API refuses
// any request that carries an Authorization header.

export type ConnectionStatus = "PENDING" | "ACTIVE" | "BLOCKED";

export interface AiPermission {
  scope: string;
  /** The consent text, e.g. "Create and change your todos". */
  label: string;
  /** Allowed in Keycloak (the agent's last sign-in included it). */
  granted: boolean;
  /** Not switched off on this page. */
  enabled: boolean;
}

export type ActivityOutcome =
  | "OK"
  | "TERMS"
  | "PENDING"
  | "BLOCKED"
  | "SWITCHED_OFF"
  | "PERMISSION_MISSING"
  | "APPROVAL_NEEDED"
  | "DENIED"
  | "INVALID_INPUT"
  | "API_ERROR"
  | "ERROR";

export interface AiActivity {
  id: string;
  at: string;
  clientId: string;
  clientHost: string;
  tool: string;
  outcome: ActivityOutcome;
  status: number | null;
}

export type ApprovalStatus =
  "PENDING" | "APPROVED" | "DENIED" | "EXPIRED" | "USED" | "CANCELLED";

export interface AiApproval {
  id: string;
  tool: string;
  clientId: string;
  clientHost: string;
  /** What the AI sent: show as plain text, never as markup. */
  args: Record<string, unknown>;
  /** `url` is the item's read route, fetched with the user's own session. */
  /** `urls` has one read route per item (a batch); `url` is the first. */
  preview: {
    path: string;
    title: string;
    details: string[];
    list?: string;
    url: string;
    urls: string[];
    /** What else the call changes: read `url`, show `text` with `{count}` when the count is above 0. */
    consequence?: { count: string; text: string; url: string };
  };
  status: ApprovalStatus;
  createdAt: string;
  expiresAt: string;
  decidedAt: string | null;
  /** Where the user decided: this page or an ntfy button on the phone. */
  decidedVia: "browser" | "phone" | null;
}

/** nexus-realtime topic of the user's approvals (only they may subscribe). */
export const approvalsTopic = (userId: string) => `mcp-approvals:${userId}`;

export interface AiConnection {
  id: string;
  /** The client's metadata document URL (its OAuth client id). */
  clientId: string;
  clientHost: string;
  status: ConnectionStatus;
  connectedAt: string;
  lastUsedAt: string;
  activatedAt: string | null;
  blockedAt: string | null;
  permissions: AiPermission[];
}

export interface RiskAcknowledgment {
  currentVersion: number;
  notice: string[];
  accepted: boolean;
  acceptedAt: string | null;
}

export interface ConnectSetup {
  connectorUrl: string;
  accountConsoleUrl: string;
}

/** A name the user recognises for a client id; the host is the fallback. */
export function aiClientLabel(
  connection: Pick<AiConnection, "clientId" | "clientHost">,
): string {
  if (connection.clientHost === "claude.ai") {
    return connection.clientId.includes("claude-code")
      ? "Claude Code"
      : "Claude";
  }
  return connection.clientHost;
}

export function useConnectedAi() {
  const fetchSetup = () => $fetch<ConnectSetup>("/api/mcp/setup");
  const fetchConnections = () =>
    $fetch<{ items: AiConnection[] }>("/api/mcp/connections");
  const setStatus = (id: string, status: "ACTIVE" | "BLOCKED") =>
    $fetch<AiConnection>(`/api/mcp/connections/${id}`, {
      method: "PATCH",
      body: { status },
    });
  const disconnectAll = () =>
    $fetch<{ blocked: number }>("/api/mcp/connections/block-all", {
      method: "POST",
    });
  const setPermission = (id: string, scope: string, enabled: boolean) =>
    $fetch<AiConnection>(`/api/mcp/connections/${id}/permissions/${scope}`, {
      method: "PUT",
      body: { enabled },
    });
  const fetchActivity = (
    query: { cursor?: string; limit?: number; clientId?: string } = {},
  ) =>
    $fetch<{ items: AiActivity[]; nextCursor: string | null }>(
      "/api/mcp/activity",
      { query },
    );
  const fetchApprovals = () =>
    $fetch<{ items: AiApproval[] }>("/api/mcp/approvals");
  const fetchApproval = (id: string) =>
    $fetch<AiApproval>(`/api/mcp/approvals/${id}`);
  const decideApproval = (id: string, status: "APPROVED" | "DENIED") =>
    $fetch<AiApproval>(`/api/mcp/approvals/${id}`, {
      method: "PATCH",
      body: { status },
    });
  const fetchAcknowledgment = () =>
    $fetch<RiskAcknowledgment>("/api/mcp/acknowledgment");
  const accept = (version: number) =>
    $fetch<RiskAcknowledgment>("/api/mcp/acknowledgment", {
      method: "PUT",
      body: { version },
    });

  return {
    fetchSetup,
    fetchConnections,
    setStatus,
    setPermission,
    disconnectAll,
    fetchActivity,
    fetchApprovals,
    fetchApproval,
    decideApproval,
    fetchAcknowledgment,
    accept,
  };
}
