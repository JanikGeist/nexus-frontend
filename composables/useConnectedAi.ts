// Data layer for the Connected AI page (nexus-mcp's page API, /api/mcp/*).
// Thin $fetch wrappers, same-origin cookie auth (no tokens): the API refuses
// any request that carries an Authorization header.

export type ConnectionStatus = 'PENDING' | 'ACTIVE' | 'BLOCKED'

export interface AiConnection {
  id: string
  /** The client's metadata document URL (its OAuth client id). */
  clientId: string
  clientHost: string
  status: ConnectionStatus
  connectedAt: string
  lastUsedAt: string
  activatedAt: string | null
  blockedAt: string | null
}

export interface RiskAcknowledgment {
  currentVersion: number
  notice: string[]
  accepted: boolean
  acceptedAt: string | null
}

export interface ConnectSetup {
  connectorUrl: string
  accountConsoleUrl: string
}

/** A name the user recognises for a client id; the host is the fallback. */
export function aiClientLabel(connection: Pick<AiConnection, 'clientId' | 'clientHost'>): string {
  if (connection.clientHost === 'claude.ai') {
    return connection.clientId.includes('claude-code') ? 'Claude Code' : 'Claude'
  }
  return connection.clientHost
}

export function useConnectedAi() {
  const fetchSetup = () => $fetch<ConnectSetup>('/api/mcp/setup')
  const fetchConnections = () => $fetch<{ items: AiConnection[] }>('/api/mcp/connections')
  const setStatus = (id: string, status: 'ACTIVE' | 'BLOCKED') =>
    $fetch<AiConnection>(`/api/mcp/connections/${id}`, { method: 'PATCH', body: { status } })
  const disconnectAll = () =>
    $fetch<{ blocked: number }>('/api/mcp/connections/block-all', { method: 'POST' })
  const fetchAcknowledgment = () => $fetch<RiskAcknowledgment>('/api/mcp/acknowledgment')
  const accept = (version: number) =>
    $fetch<RiskAcknowledgment>('/api/mcp/acknowledgment', { method: 'PUT', body: { version } })

  return { fetchSetup, fetchConnections, setStatus, disconnectAll, fetchAcknowledgment, accept }
}
