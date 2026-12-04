/**
 * The pseudo tool of the bulk-write guard: the AI client made many changes in
 * a row and asks to carry on (no item to show, only the tools it used).
 */
export const BULK_WRITE_TOOL = "_bulk_write";

/**
 * Tool names were `<source>.<name>` until TKT-174 and are `<source>_<name>`
 * now; rows stored before the migration (and a bulk approval's `recentTools`
 * written by the old release) may still carry the dot.
 */
export function toolName(name: string): string {
  return /^[a-z]+\.[a-z_]+$/.test(name) ? name.replace(".", "_") : name;
}

export function isBulkApproval(approval: { tool: string }): boolean {
  return approval.tool === BULK_WRITE_TOOL;
}

/** `todos_complete ×8, todos_update ×2` from the approval's `recentTools`. */
export function bulkSummary(args: Record<string, unknown>): string {
  const tools = Array.isArray(args["recentTools"])
    ? (args["recentTools"] as unknown[]).filter(
        (t): t is string => typeof t === "string",
      )
    : [];
  const counts = new Map<string, number>();
  for (const raw of tools) {
    const name = toolName(raw);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, n]) => `${name} ×${n}`).join(", ");
}

/** How many changes the guard counted. */
export function bulkCount(args: Record<string, unknown>): number {
  return Array.isArray(args["recentTools"]) ? args["recentTools"].length : 0;
}
