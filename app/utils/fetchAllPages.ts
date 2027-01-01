/** A page of a list, as the services return it (TKT-128). */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/**
 * Every item of a `{ items, nextCursor }` list, following the cursor to the
 * end. A bare array is taken as the whole list, so this also works against a
 * service from before paging. The first request carries no paging parameter
 * for the same reason: an older service refuses unknown query fields.
 */
export async function fetchAllPages<T>(
  url: string,
  query: Record<string, unknown> = {},
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<T> | T[] = await $fetch<Page<T> | T[]>(url, {
      query: cursor ? { ...query, cursor } : query,
    });
    if (Array.isArray(page)) return page;
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}
