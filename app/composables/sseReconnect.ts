// Shared by the two live channels (useRealtime, useTripLive).
//
// A browser retries an EventSource itself only while the connection broke after
// it was open. A non-200 answer (a 502 from Traefik while a container restarts,
// a 5xx from the service) "fails the connection": readyState becomes CLOSED and
// nothing ever tries again. Those cases are reconnected here, with a delay that
// grows and is randomised so a restart does not bring every tab back in the
// same second.

/** First delay; doubles with every consecutive failure. */
const BASE_DELAY_MS = 1_000;

/** The longest the channel waits between attempts. */
const MAX_DELAY_MS = 30_000;

/**
 * How long a stream must have been up for its end to count as a fresh failure
 * rather than part of a flapping series (a stream that opens but is dropped
 * again at once, e.g. its topics refused, keeps backing off).
 */
export const STABLE_MS = 10_000;

/**
 * Failures in a row after which the page is told it is stale (`lost`) and an
 * ordinary request checks whether the session is what ended.
 */
export const LOST_AFTER = 3;

/**
 * Delay before reconnect attempt `attempt` (0 for the first): exponential up to
 * MAX_DELAY_MS, with equal jitter — half fixed, half random — so it never
 * collapses to zero and never synchronises across tabs.
 */
export function reconnectDelay(
  attempt: number,
  random: () => number = Math.random,
): number {
  const ceiling = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt);
  return Math.round(ceiling / 2 + (ceiling / 2) * random());
}
