// Data layer for the nexus-vacations service (/api/vacations/*).
// Thin $fetch wrappers, same-origin cookie auth (no tokens) — mirrors useTodos.ts.
//
// Trip membership is NOT modelled here: beyond the trip's creator it lives
// entirely in nexus-sharing as `trip` Shares. Inviting someone is a direct
// createShare() call (see composables/useSharing.ts); this service only reads
// the resulting roster back via /access.

export type TripStatus = 'PLANNING' | 'LOCKED'
export type VoteValue = 'UP' | 'DOWN'

export interface FlightTimeOrigin {
  code: string
  name: string
  lat: number
  lng: number
}

export interface FlightTimeEstimate {
  minutes: number
  distanceKm: number
  origin: FlightTimeOrigin
  method: string
  /** Always true today — no implementation sources real scheduled-flight data. */
  estimated: boolean
  note: string
}

export interface Voter {
  userId: string
  username: string
  value: VoteValue
}

export interface Proposal {
  id: string
  tripId: string
  createdBy: string
  label: string | null
  lat: number
  lng: number
  createdAt: string
  upvotes: number
  downvotes: number
  myVote: VoteValue | null
  commentCount: number
  flightTimeFromGermany: FlightTimeEstimate
  /** Absent when the trip has anonymousVoting on — the API omits it entirely. */
  voters?: Voter[]
}

/** Just enough of the winning proposal to name it on a trip card. */
export interface LockedProposalSummary {
  id: string
  label: string | null
  lat: number
  lng: number
}

export interface Trip {
  id: string
  name: string
  createdBy: string
  maxProposalsPerUser: number | null
  anonymousVoting: boolean
  status: TripStatus
  lockedProposalId: string | null
  createdAt: string
  updatedAt: string
  /**
   * Present on the list endpoint only, and non-null only for a locked trip:
   * the destination that was chosen. The detail endpoint carries the full
   * proposals array instead.
   */
  lockedProposal?: LockedProposalSummary | null
}

export interface TripAccess {
  owner: boolean
  write: boolean
}

export interface TripDetail extends Trip {
  myAccess: TripAccess
  proposals: Proposal[]
}

export interface TripMember {
  /** Null for the trip's owner, who holds no share and so cannot be revoked. */
  shareId: string | null
  userId: string
  username: string
  write: boolean
  owner: boolean
}

export interface TripComment {
  id: string
  proposalId: string
  userId: string
  username: string
  body: string
  createdAt: string
}

export interface CreateTripDto {
  name: string
}

export interface UpdateTripSettingsDto {
  maxProposalsPerUser?: number | null
  anonymousVoting?: boolean
}

export interface CreateProposalDto {
  lat: number
  lng: number
  label?: string
}

export function useVacations() {
  // ── Trips ───────────────────────────────────────────────────────────────────
  const fetchTrips = () => $fetch<Trip[]>('/api/vacations')
  const getTrip = (id: string) => $fetch<TripDetail>(`/api/vacations/${id}`)
  const createTrip = (dto: CreateTripDto) =>
    $fetch<Trip>('/api/vacations', { method: 'POST', body: dto })
  const renameTrip = (id: string, name: string) =>
    $fetch<Trip>(`/api/vacations/${id}`, { method: 'PATCH', body: { name } })
  const deleteTrip = (id: string) =>
    $fetch(`/api/vacations/${id}`, { method: 'DELETE' })
  const updateSettings = (id: string, dto: UpdateTripSettingsDto) =>
    $fetch<Trip>(`/api/vacations/${id}/settings`, { method: 'PATCH', body: dto })
  const lockTrip = (id: string, proposalId: string) =>
    $fetch<Trip>(`/api/vacations/${id}/lock`, { method: 'POST', body: { proposalId } })
  const unlockTrip = (id: string) =>
    $fetch<Trip>(`/api/vacations/${id}/unlock`, { method: 'POST' })

  // ── Proposals ───────────────────────────────────────────────────────────────
  const createProposal = (tripId: string, dto: CreateProposalDto) =>
    $fetch<Proposal>(`/api/vacations/${tripId}/proposals`, { method: 'POST', body: dto })
  const deleteProposal = (tripId: string, proposalId: string) =>
    $fetch(`/api/vacations/${tripId}/proposals/${proposalId}`, { method: 'DELETE' })

  // ── Votes ───────────────────────────────────────────────────────────────────
  // Re-voting overwrites; the API upserts on (proposal, user).
  const castVote = (tripId: string, proposalId: string, value: 'up' | 'down') =>
    $fetch(`/api/vacations/${tripId}/proposals/${proposalId}/vote`, {
      method: 'PUT',
      body: { value },
    })
  const removeVote = (tripId: string, proposalId: string) =>
    $fetch(`/api/vacations/${tripId}/proposals/${proposalId}/vote`, { method: 'DELETE' })

  // ── Comments ────────────────────────────────────────────────────────────────
  const listComments = (tripId: string, proposalId: string) =>
    $fetch<TripComment[]>(`/api/vacations/${tripId}/proposals/${proposalId}/comments`)
  const addComment = (tripId: string, proposalId: string, body: string) =>
    $fetch<TripComment>(`/api/vacations/${tripId}/proposals/${proposalId}/comments`, {
      method: 'POST',
      body: { body },
    })
  const deleteComment = (tripId: string, proposalId: string, commentId: string) =>
    $fetch(`/api/vacations/${tripId}/proposals/${proposalId}/comments/${commentId}`, {
      method: 'DELETE',
    })

  // ── Access ──────────────────────────────────────────────────────────────────
  // Reads the nexus-sharing roster; inviting is createShare() from useSharing.
  const listAccess = (tripId: string) =>
    $fetch<TripMember[]>(`/api/vacations/${tripId}/access`)
  const revokeAccess = (tripId: string, shareId: string) =>
    $fetch(`/api/vacations/${tripId}/access/${shareId}`, { method: 'DELETE' })

  return {
    fetchTrips,
    getTrip,
    createTrip,
    renameTrip,
    deleteTrip,
    updateSettings,
    lockTrip,
    unlockTrip,
    createProposal,
    deleteProposal,
    castVote,
    removeVote,
    listComments,
    addComment,
    deleteComment,
    listAccess,
    revokeAccess,
  }
}

// ── UI preferences ────────────────────────────────────────────────────────────

const FOLLOW_SELECTION_KEY = 'nexus-vacations-follow-selection'
let followWatcherArmed = false

/**
 * Whether selecting a proposal recentres the map on it.
 *
 * Purely a display preference, so it is never sent to the API — it lives in
 * sessionStorage, which keeps the choice across a refresh but drops it when the
 * tab closes. That matches how transient the setting is: unlike anonymousVoting
 * or the proposal cap, it affects only your own view, not the trip.
 */
export function useMapFollowSelection() {
  const follow = useState<boolean>('vacations-follow-selection', () => {
    if (import.meta.client) {
      const stored = sessionStorage.getItem(FOLLOW_SELECTION_KEY)
      if (stored !== null) return stored === '1'
    }
    return true
  })

  // useState is shared, so arm the persistence watcher once rather than per caller.
  if (import.meta.client && !followWatcherArmed) {
    followWatcherArmed = true
    watch(follow, (v) => {
      sessionStorage.setItem(FOLLOW_SELECTION_KEY, v ? '1' : '0')
    })
  }

  return follow
}

// ── Presentation helpers ──────────────────────────────────────────────────────

/** "3h 20m" / "45m" — flight estimates are always minutes on the wire. */
export function formatFlightTime(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

/** Human-readable coordinate, used when a proposal has no label. */
export function formatCoords(lat: number, lng: number): string {
  const ns = lat >= 0 ? 'N' : 'S'
  const ew = lng >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lng).toFixed(2)}°${ew}`
}

/** Accepts anything with a label and coordinates, so trip cards can use it too. */
export function proposalTitle(
  proposal: Pick<Proposal, 'label' | 'lat' | 'lng'>,
): string {
  return proposal.label || formatCoords(proposal.lat, proposal.lng)
}

export function netScore(proposal: Proposal): number {
  return proposal.upvotes - proposal.downvotes
}
