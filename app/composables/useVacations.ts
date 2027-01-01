// Data layer for the nexus-vacations service (/api/vacations/*).
// Thin $fetch wrappers, same-origin cookie auth (no tokens) — mirrors useTodos.ts.
//
// Trip membership is NOT modelled here: beyond the trip's creator it lives
// entirely in nexus-sharing as `trip` Shares. Inviting someone is a direct
// createShare() call (see composables/useSharing.ts); this service only reads
// the resulting roster back via /access.

export type TripStatus = "PLANNING" | "RUNOFF" | "LOCKED";
export type VoteValue = "UP" | "DOWN";

/** An ISO 3166-1 alpha-2 country, resolved to its name — used both for a
 *  proposal's destination and for the trip's departure country. */
/** One place suggestion from the map's search box. */
export interface PlaceResult {
  id: string;
  /** The place itself, e.g. "Lisbon". */
  name: string;
  /** Human subtitle placing it, e.g. "Vernazza, La Spezia, Italy". Empty for
   *  a country, whose name is already its own context. */
  context: string;
  lat: number;
  lng: number;
  /** [minLng, minLat, maxLng, maxLat]. Absent for point features, and for
   *  boxes too wide to be worth zooming to. */
  bbox?: [number, number, number, number];
  countryCode?: string;
  /** Coarse feature class, e.g. "city", "street". */
  kind?: string;
}

export interface CountryOption {
  code: string;
  name: string;
}

export interface DestinationAirport {
  iata: string;
  name: string;
  country: string;
  /** Airport -> the proposal's actual pin, not the destination country. */
  distanceKm: number;
}

/**
 * Everything nexus-vacations knows about a proposal's location, computed
 * offline from bundled airport/country data — no estimated flight time, no
 * price. distanceKm/measuredFrom/searchUrl are null whenever there's no
 * effective departure country (trip has none set, and no ?origin= override
 * is active); country/airport are independent of that and always populated
 * when resolvable.
 */
export interface DestinationInfo {
  country: CountryOption | null;
  airport: DestinationAirport | null;
  distanceKm: number | null;
  measuredFrom: { iata: string; name: string } | null;
  searchUrl: string | null;
}

export interface Voter {
  userId: string;
  username: string;
  value: VoteValue;
}

export interface Proposal {
  id: string;
  tripId: string;
  createdBy: string;
  label: string | null;
  lat: number;
  lng: number;
  createdAt: string;
  upvotes: number;
  downvotes: number;
  myVote: VoteValue | null;
  commentCount: number;
  /** Picked by the owner for the trip's runoff; stays set once locked. */
  isFinalist: boolean;
  destination: DestinationInfo;
  /** Absent when the trip has anonymousVoting on — the API omits it entirely. */
  voters?: Voter[];
}

/** Just enough of the winning proposal to name it on a trip card. */
export interface LockedProposalSummary {
  id: string;
  label: string | null;
  lat: number;
  lng: number;
}

export interface Trip {
  id: string;
  name: string;
  createdBy: string;
  maxProposalsPerUser: number | null;
  anonymousVoting: boolean;
  status: TripStatus;
  lockedProposalId: string | null;
  /**
   * The nexus-realtime room for this trip's chat, or null if it has not been
   * opened yet — a trip predating the feature, or one created while
   * nexus-realtime was down. `ensureTripChat` opens it on demand.
   */
  chatRoomId: string | null;
  createdAt: string;
  updatedAt: string;
  /**
   * Present on the list endpoint only, and non-null only for a locked trip:
   * the destination that was chosen. The detail endpoint carries the full
   * proposals array instead.
   */
  lockedProposal?: LockedProposalSummary | null;
}

export interface TripAccess {
  owner: boolean;
  write: boolean;
}

/**
 * The runoff as this viewer is allowed to see it. The API decides what is
 * hidden: `tallies` is null for members until the trip is locked, and
 * `voters`/`results` are absent under anonymousVoting.
 */
export interface TripRunoff {
  finalistIds: string[];
  votesCast: number;
  /** The finalist this viewer picked. */
  myVote: string | null;
  tallies: Record<string, number> | null;
  /** Who has voted, not for what. */
  voters?: { userId: string; username: string }[];
  /** Who voted for what — only once the trip is locked. */
  results?: { userId: string; username: string; proposalId: string }[];
}

export interface TripDetail extends Trip {
  myAccess: TripAccess;
  proposals: Proposal[];
  /** Null unless the trip is in a runoff, or was locked out of one. */
  runoff: TripRunoff | null;
  /** The trip's stored departure country (owner-set), independent of any
   *  ?origin= override used to fetch this response. */
  originCountry: CountryOption | null;
  /** Whichever country each proposal's distance/searchUrl was actually
   *  computed from — originCountry, or the override if one was requested. */
  effectiveOriginCountry: CountryOption | null;
  /** True when this response reflects a ?origin= override rather than the
   *  trip's stored departure country. */
  originOverridden: boolean;
}

export interface TripMember {
  /** Null for the trip's owner, who holds no share and so cannot be revoked. */
  shareId: string | null;
  userId: string;
  username: string;
  write: boolean;
  owner: boolean;
}

/**
 * The bytes live in nexus-files, but only the member who posted the photo can
 * fetch them from there — `url` points at nexus-vacations, which checks trip
 * membership and proxies. It is an <img> src, not something to $fetch.
 */
export interface CommentAttachment {
  id: string;
  filename: string;
  contentType: string;
  url: string;
}

/**
 * A link found in a comment body, unfurled server-side into a preview card.
 *
 * `imageUrl` is a route on nexus-vacations, never the origin's own CDN: the
 * service proxies the image so an expired signature or a hotlink block is its
 * problem, and so reading a thread never makes the browser talk to Instagram.
 */
export interface CommentLinkPreview {
  id: string;
  /** Where the card goes when clicked — the URL as posted. */
  url: string;
  /** PENDING while the unfurl is still running, then READY or FAILED. */
  status: "PENDING" | "READY" | "FAILED";
  siteName: string | null;
  title: string | null;
  description: string | null;
  imageUrl: string | null;
}

export interface TripComment {
  id: string;
  proposalId: string;
  userId: string;
  username: string;
  /** Empty for a photo-only comment. */
  body: string;
  createdAt: string;
  attachments: CommentAttachment[];
  links: CommentLinkPreview[];
}

export interface CreateTripDto {
  name: string;
}

export interface UpdateTripSettingsDto {
  maxProposalsPerUser?: number | null;
  anonymousVoting?: boolean;
  /** ISO 3166-1 alpha-2, e.g. "DE". Pass null to unset. */
  originCountry?: string | null;
}

export interface CreateProposalDto {
  lat: number;
  lng: number;
  label?: string;
}

export function useVacations() {
  // ── Trips ───────────────────────────────────────────────────────────────────
  const fetchTrips = () => fetchAllPages<Trip>("/api/vacations");
  // originOverride is session-only (see useOriginOverride) — it's never
  // written to the trip, just passed through on this one request.
  const getTrip = (id: string, originOverride?: string) =>
    $fetch<TripDetail>(`/api/vacations/${id}`, {
      query: originOverride ? { origin: originOverride } : undefined,
    });
  // Countries with at least one scheduled-service airport — the selectable
  // set for "departing from", shared by the settings picker and the
  // per-viewer override.
  const fetchCountries = () =>
    $fetch<CountryOption[]>("/api/vacations/countries");
  // Type-ahead place search behind the map's search box. The signal lets the
  // caller abort an in-flight lookup when the query moves on; a 503 means the
  // geocoder is unreachable, which the caller must show differently from an
  // empty result (see nexus-vacations' src/geocoding/).
  const searchPlaces = (q: string, signal?: AbortSignal) =>
    $fetch<PlaceResult[]>("/api/vacations/places", { query: { q }, signal });
  const createTrip = (dto: CreateTripDto) =>
    $fetch<Trip>("/api/vacations", { method: "POST", body: dto });
  const renameTrip = (id: string, name: string) =>
    $fetch<Trip>(`/api/vacations/${id}`, { method: "PATCH", body: { name } });
  const deleteTrip = (id: string) =>
    $fetch(`/api/vacations/${id}`, { method: "DELETE" });
  const updateSettings = (id: string, dto: UpdateTripSettingsDto) =>
    $fetch<Trip>(`/api/vacations/${id}/settings`, {
      method: "PATCH",
      body: dto,
    });
  const lockTrip = (id: string, proposalId: string) =>
    $fetch<Trip>(`/api/vacations/${id}/lock`, {
      method: "POST",
      body: { proposalId },
    });
  const unlockTrip = (id: string) =>
    $fetch<Trip>(`/api/vacations/${id}/unlock`, { method: "POST" });

  // ── Runoff ──────────────────────────────────────────────────────────────────
  // One vote per member among the finalists; re-voting moves it.
  const startRunoff = (id: string, proposalIds: string[]) =>
    $fetch<Trip>(`/api/vacations/${id}/runoff`, {
      method: "POST",
      body: { proposalIds },
    });
  const cancelRunoff = (id: string) =>
    $fetch(`/api/vacations/${id}/runoff`, { method: "DELETE" });
  const castRunoffVote = (id: string, proposalId: string) =>
    $fetch(`/api/vacations/${id}/runoff/vote`, {
      method: "PUT",
      body: { proposalId },
    });
  const removeRunoffVote = (id: string) =>
    $fetch(`/api/vacations/${id}/runoff/vote`, { method: "DELETE" });

  // ── Proposals ───────────────────────────────────────────────────────────────
  const createProposal = (tripId: string, dto: CreateProposalDto) =>
    $fetch<Proposal>(`/api/vacations/${tripId}/proposals`, {
      method: "POST",
      body: dto,
    });
  const deleteProposal = (tripId: string, proposalId: string) =>
    $fetch(`/api/vacations/${tripId}/proposals/${proposalId}`, {
      method: "DELETE",
    });

  // ── Votes ───────────────────────────────────────────────────────────────────
  // Re-voting overwrites; the API upserts on (proposal, user).
  const castVote = (tripId: string, proposalId: string, value: "up" | "down") =>
    $fetch(`/api/vacations/${tripId}/proposals/${proposalId}/vote`, {
      method: "PUT",
      body: { value },
    });
  const removeVote = (tripId: string, proposalId: string) =>
    $fetch(`/api/vacations/${tripId}/proposals/${proposalId}/vote`, {
      method: "DELETE",
    });

  // ── Comments ────────────────────────────────────────────────────────────────
  const listComments = (tripId: string, proposalId: string) =>
    $fetch<TripComment[]>(
      `/api/vacations/${tripId}/proposals/${proposalId}/comments`,
    );
  const addComment = (
    tripId: string,
    proposalId: string,
    body: string,
    photoFileIds: string[] = [],
  ) =>
    $fetch<TripComment>(
      `/api/vacations/${tripId}/proposals/${proposalId}/comments`,
      {
        method: "POST",
        body: { body, photoFileIds },
      },
    );
  const deleteComment = (
    tripId: string,
    proposalId: string,
    commentId: string,
  ) =>
    $fetch(
      `/api/vacations/${tripId}/proposals/${proposalId}/comments/${commentId}`,
      {
        method: "DELETE",
      },
    );

  // ── Access ──────────────────────────────────────────────────────────────────
  // Reads the nexus-sharing roster; inviting is createShare() from useSharing.
  /**
   * The trip's chat room id, opening the room if it does not exist yet.
   *
   * Idempotent, and always owned to the trip's creator rather than the caller,
   * so any member may heal a trip whose room was never opened.
   */
  const ensureTripChat = (tripId: string) =>
    $fetch<{ chatRoomId: string | null }>(`/api/vacations/${tripId}/chat`, {
      method: "POST",
    });

  const listAccess = (tripId: string) =>
    $fetch<TripMember[]>(`/api/vacations/${tripId}/access`);
  const revokeAccess = (tripId: string, shareId: string) =>
    $fetch(`/api/vacations/${tripId}/access/${shareId}`, { method: "DELETE" });

  return {
    fetchTrips,
    getTrip,
    fetchCountries,
    searchPlaces,
    createTrip,
    renameTrip,
    deleteTrip,
    updateSettings,
    lockTrip,
    unlockTrip,
    startRunoff,
    cancelRunoff,
    castRunoffVote,
    removeRunoffVote,
    createProposal,
    deleteProposal,
    castVote,
    removeVote,
    listComments,
    addComment,
    deleteComment,
    ensureTripChat,
    listAccess,
    revokeAccess,
  };
}

// ── UI preferences ────────────────────────────────────────────────────────────

const FOLLOW_SELECTION_KEY = "nexus-vacations-follow-selection";
let followWatcherArmed = false;

/**
 * Whether selecting a proposal recentres the map on it.
 *
 * Purely a display preference, so it is never sent to the API — it lives in
 * sessionStorage, which keeps the choice across a refresh but drops it when the
 * tab closes. That matches how transient the setting is: unlike anonymousVoting
 * or the proposal cap, it affects only your own view, not the trip.
 */
export function useMapFollowSelection() {
  const follow = useState<boolean>("vacations-follow-selection", () => {
    if (import.meta.client) {
      const stored = sessionStorage.getItem(FOLLOW_SELECTION_KEY);
      if (stored !== null) return stored === "1";
    }
    return true;
  });

  // useState is shared, so arm the persistence watcher once rather than per caller.
  if (import.meta.client && !followWatcherArmed) {
    followWatcherArmed = true;
    watch(follow, (v) => {
      sessionStorage.setItem(FOLLOW_SELECTION_KEY, v ? "1" : "0");
    });
  }

  return follow;
}

export type MapBasemap = "map" | "satellite";

const BASEMAP_KEY = "nexus-vacations-basemap";
let basemapWatcherArmed = false;

/**
 * Street map or satellite imagery for the trip map.
 *
 * Unlike following, this is a lasting taste rather than a per-session mood, so
 * it lives in localStorage. Storage can be unavailable (private windows,
 * blocked site data), hence the try/catch: the map then just opens on the
 * street map and the toggle still works for the visit.
 */
export function useMapBasemap() {
  const basemap = useState<MapBasemap>("vacations-basemap", () => {
    if (import.meta.client) {
      try {
        if (localStorage.getItem(BASEMAP_KEY) === "satellite")
          return "satellite";
      } catch {
        /* storage unavailable — fall through to the default */
      }
    }
    return "map";
  });

  if (import.meta.client && !basemapWatcherArmed) {
    basemapWatcherArmed = true;
    watch(basemap, (v) => {
      try {
        localStorage.setItem(BASEMAP_KEY, v);
      } catch {
        /* not persisted; the choice still holds for this visit */
      }
    });
  }

  return basemap;
}

const ORIGIN_OVERRIDE_STORAGE_PREFIX = "nexus-vacations-origin-override:";
const originOverrideWatchersArmed = new Set<string>();

/**
 * A viewer's temporary "view departures from my country too" choice for one
 * trip — never written to the trip (see useVacations().getTrip's
 * originOverride param), and deliberately keyed per trip id in both the
 * useState key and the sessionStorage key so switching between two open
 * trips in different tabs doesn't have one clobber the other's choice, the
 * way a single shared key would.
 */
export function useOriginOverride(tripId: string) {
  const storageKey = ORIGIN_OVERRIDE_STORAGE_PREFIX + tripId;
  const stateKey = `vacations-origin-override-${tripId}`;

  const override = useState<string | null>(stateKey, () => {
    if (import.meta.client) return sessionStorage.getItem(storageKey);
    return null;
  });

  if (import.meta.client && !originOverrideWatchersArmed.has(stateKey)) {
    originOverrideWatchersArmed.add(stateKey);
    watch(override, (v) => {
      if (v) sessionStorage.setItem(storageKey, v);
      else sessionStorage.removeItem(storageKey);
    });
  }

  return override;
}

// ── Presentation helpers ──────────────────────────────────────────────────────

/** "2,190 km" — distances are already great-circle km on the wire; this only
 *  adds locale-aware grouping for display. */
export function formatDistance(km: number): string {
  return `${Math.round(km).toLocaleString()} km`;
}

/** Human-readable coordinate, used when a proposal has no label. */
export function formatCoords(lat: number, lng: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lng).toFixed(2)}°${ew}`;
}

/** Accepts anything with a label and coordinates, so trip cards can use it too. */
export function proposalTitle(
  proposal: Pick<Proposal, "label" | "lat" | "lng">,
): string {
  return proposal.label || formatCoords(proposal.lat, proposal.lng);
}

/** The badge a trip wears in the list and on its own page. */
export function tripStatusBadge(status: TripStatus): {
  label: string;
  color: "primary" | "warning" | "neutral";
} {
  if (status === "LOCKED") return { label: "Decided", color: "primary" };
  if (status === "RUNOFF") return { label: "Runoff", color: "warning" };
  return { label: "Planning", color: "neutral" };
}

export function netScore(proposal: Proposal): number {
  return proposal.upvotes - proposal.downvotes;
}
