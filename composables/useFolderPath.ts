interface FolderNode {
  id: string;
  name: string;
}

interface FolderPage {
  items: FolderNode[];
  nextCursor: string | null;
}

/**
 * Resolves (or creates) a nested folder path.
 * The first segment is looked up among the user's root-level folders (parentId = null).
 * Subsequent segments are looked up among the previous folder's children.
 * Returns the ID of the deepest folder.
 */
export async function ensureFolderPath(segments: string[]): Promise<string> {
  if (segments.length === 0)
    throw new Error("ensureFolderPath: segments must not be empty");

  let currentId: string | null = null;

  for (const name of segments) {
    const page: FolderPage =
      currentId === null
        ? await $fetch<FolderPage>("/api/files/folders/root")
        : await $fetch<FolderPage>(`/api/files/folders/${currentId}/children`);

    const existing = page.items.find((f) => f.name === name);

    if (existing) {
      currentId = existing.id;
    } else {
      const body: { name: string; parentId?: string } = { name };
      if (currentId !== null) body.parentId = currentId;
      const created = await $fetch<FolderNode>("/api/files/folders", {
        method: "POST",
        body,
      });
      currentId = created.id;
    }
  }

  return currentId!;
}
