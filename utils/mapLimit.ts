/**
 * Runs `fn` over `items` with at most `limit` calls in flight, so a list of a
 * hundred entries doesn't open a hundred requests at once (the browser queues
 * them behind each other anyway, and the services' rate limits count them).
 * Results come back in the order of `items`; `fn` is expected to handle its own
 * failures.
 */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]!, index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}
