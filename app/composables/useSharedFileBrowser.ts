import { apiErrorMessage, responseErrorMessage } from "~/utils/apiError";
import { ref, computed, watch } from "vue";
import type {
  Folder,
  FileItem,
  FolderStackEntry,
  FolderPage,
  FilePage,
  FileType,
  FileUploadStatus,
} from "./files.types";
import { formatBytes, formatDate } from "./useFileBrowser";

// How many files to upload at once. iPhone-sized batches (100+ HEIC photos)
// would otherwise crawl through one strictly sequential request at a time;
// a small pool lets requests overlap without hammering the API or the
// per-file folder-ownership check on the server.
const UPLOAD_CONCURRENCY = 4;

export interface SharedFileBrowserConfig {
  rootFolderId: string;
  accessToken: string;
  /** 'public' for unauthenticated share links, 'user' for user-to-user shares (requires session). */
  mode: "public" | "user";
  /** Called when a request fails with 401 — should return a fresh access token. */
  refreshAccessToken?: () => Promise<string>;
}

function isUnauthorized(err: unknown): boolean {
  const e = err as {
    status?: number;
    statusCode?: number;
    response?: { status?: number };
  };
  const status = e?.status ?? e?.statusCode ?? e?.response?.status;
  return status === 401;
}

export function useSharedFileBrowser(config: SharedFileBrowserConfig) {
  const toast = useToast();

  // Mutable token — updated by refresh logic
  let currentToken = config.accessToken;
  const folderBase = `/api/files/shared/${config.mode}/folders`;

  // ── State ──────────────────────────────────────────────────────────────────
  const folders = ref<Folder[]>([]);
  const files = ref<FileItem[]>([]);
  const folderStack = ref<FolderStackEntry[]>([]);
  const loading = ref(false);
  const loadingMore = ref(false);
  const uploading = ref(false);
  // Per-file status for the batch currently in `uploadFiles`, indexed the same
  // as the array passed in, so the confirm dialog can show live progress
  // instead of a single spinner for the whole 10-minute batch.
  const uploadStatuses = ref<FileUploadStatus[]>([]);
  const deletingId = ref<string | null>(null);
  const folderCursor = ref<string | null>(null);
  const fileCursor = ref<string | null>(null);

  // File-type filter — persisted to localStorage; applied server-side
  const fileType = ref<FileType>(
    import.meta.client
      ? ((localStorage.getItem("shared:type") as FileType) ?? "all")
      : "all",
  );
  watch(fileType, (v) => {
    if (import.meta.client) localStorage.setItem("shared:type", v);
  });
  // Appends `?type=`/`&type=` to a list URL when a filter is active.
  const typeParam = (sep: "?" | "&") =>
    fileType.value !== "all" ? `${sep}type=${fileType.value}` : "";

  function setFileType(t: FileType) {
    if (t === fileType.value) return;
    fileType.value = t;
    loadItems();
  }

  // ── Computed ───────────────────────────────────────────────────────────────
  const currentFolderId = computed(
    () => folderStack.value.at(-1)?.id ?? config.rootFolderId,
  );
  const hasMoreFolders = computed(() => folderCursor.value !== null);
  const hasMoreFiles = computed(() => fileCursor.value !== null);

  // ── Fetch helpers ──────────────────────────────────────────────────────────

  async function refreshToken(): Promise<boolean> {
    if (!config.refreshAccessToken) return false;
    try {
      currentToken = await config.refreshAccessToken();
      return true;
    } catch {
      return false;
    }
  }

  async function sharedFetch<T>(url: string): Promise<T> {
    try {
      return await $fetch<T, string>(url, {
        headers: { "X-Share-Access-Token": currentToken },
      });
    } catch (err: unknown) {
      if (isUnauthorized(err) && (await refreshToken())) {
        return $fetch<T, string>(url, {
          headers: { "X-Share-Access-Token": currentToken },
        });
      }
      throw err;
    }
  }

  async function sharedNativeFetch(
    url: string,
    init?: RequestInit,
  ): Promise<Response> {
    const headers = {
      ...((init?.headers as Record<string, string>) ?? {}),
      "X-Share-Access-Token": currentToken,
    };
    let res = await fetch(url, { ...init, headers });
    if (res.status === 401 && (await refreshToken())) {
      headers["X-Share-Access-Token"] = currentToken;
      res = await fetch(url, { ...init, headers });
    }
    return res;
  }

  // ── Load ───────────────────────────────────────────────────────────────────
  async function loadItems() {
    loading.value = true;
    folders.value = [];
    files.value = [];
    folderCursor.value = null;
    fileCursor.value = null;
    try {
      const folderId = currentFolderId.value;
      const baseUrl = `${folderBase}/${folderId}`;
      const [foldersResult, filesResult] = await Promise.allSettled([
        sharedFetch<FolderPage>(`${baseUrl}/children`),
        sharedFetch<FilePage>(`${baseUrl}/files${typeParam("?")}`),
      ]);
      if (foldersResult.status === "fulfilled") {
        folders.value = foldersResult.value.items;
        folderCursor.value = foldersResult.value.nextCursor;
      } else {
        toast.add({
          title: "Failed to load folders",
          description: apiErrorMessage(foldersResult.reason),
          color: "error",
        });
      }
      if (filesResult.status === "fulfilled") {
        files.value = filesResult.value.items;
        fileCursor.value = filesResult.value.nextCursor;
      } else {
        toast.add({
          title: "Failed to load files",
          description: apiErrorMessage(filesResult.reason),
          color: "error",
        });
      }
    } finally {
      loading.value = false;
    }
  }

  async function loadMoreFolders() {
    if (!folderCursor.value) return;
    loadingMore.value = true;
    try {
      const folderId = currentFolderId.value;
      const fp = await sharedFetch<FolderPage>(
        `${folderBase}/${folderId}/children?cursor=${folderCursor.value}`,
      );
      folders.value.push(...fp.items);
      folderCursor.value = fp.nextCursor;
    } catch (err: unknown) {
      toast.add({
        title: "Failed to load more",
        description: apiErrorMessage(err),
        color: "error",
      });
    } finally {
      loadingMore.value = false;
    }
  }

  async function loadMoreFiles() {
    if (!fileCursor.value) return;
    loadingMore.value = true;
    try {
      const folderId = currentFolderId.value;
      const filep = await sharedFetch<FilePage>(
        `${folderBase}/${folderId}/files?cursor=${fileCursor.value}${typeParam("&")}`,
      );
      files.value.push(...filep.items);
      fileCursor.value = filep.nextCursor;
    } catch (err: unknown) {
      toast.add({
        title: "Failed to load more",
        description: apiErrorMessage(err),
        color: "error",
      });
    } finally {
      loadingMore.value = false;
    }
  }

  // ── Navigation ─────────────────────────────────────────────────────────────
  function enterFolder(folder: Folder) {
    folderStack.value.push({ id: folder.id, name: folder.name });
    loadItems();
  }

  function navigateTo(index: number) {
    folderStack.value = folderStack.value.slice(0, index + 1);
    loadItems();
  }

  function goRoot() {
    folderStack.value = [];
    loadItems();
  }

  // ── Upload ─────────────────────────────────────────────────────────────────
  async function uploadFile(file: File) {
    const folderId = currentFolderId.value;
    uploading.value = true;
    await refreshToken();
    try {
      const qs = new URLSearchParams({
        filename: file.name,
        sizeBytes: String(file.size),
      });
      const response = await sharedNativeFetch(
        `${folderBase}/${folderId}/files?${qs.toString()}`,
        {
          method: "POST",
          headers: {
            "Content-Type": file.type || "application/octet-stream",
          },
          body: file,
        },
      );
      if (!response.ok) {
        throw new Error(
          await responseErrorMessage(
            response,
            `Upload failed with status ${response.status}`,
          ),
        );
      }
      await loadItems();
      toast.add({ title: `Uploaded ${file.name}`, color: "success" });
    } catch (err: unknown) {
      toast.add({
        title: "Upload failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    } finally {
      uploading.value = false;
    }
  }

  async function uploadOne(file: File, folderId: string): Promise<void> {
    const qs = new URLSearchParams({
      filename: file.name,
      sizeBytes: String(file.size),
    });
    const response = await sharedNativeFetch(
      `${folderBase}/${folderId}/files?${qs.toString()}`,
      {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
        },
        body: file,
      },
    );
    if (!response.ok) {
      throw new Error(
        await responseErrorMessage(
          response,
          `Upload failed with status ${response.status}`,
        ),
      );
    }
  }

  /**
   * Upload several files with bounded concurrency, tracking per-file status
   * in `uploadStatuses` so a long batch (e.g. 160 iPhone photos) shows live
   * progress instead of one spinner covering the whole upload.
   */
  async function uploadFiles(filesToUpload: File[]) {
    if (!filesToUpload.length) return;
    const folderId = currentFolderId.value;
    uploading.value = true;
    uploadStatuses.value = filesToUpload.map(() => "pending");
    await refreshToken();
    let succeeded = 0;
    const failed: string[] = [];
    try {
      let nextIndex = 0;
      async function worker() {
        while (nextIndex < filesToUpload.length) {
          const index = nextIndex++;
          const file = filesToUpload[index]!;
          uploadStatuses.value[index] = "uploading";
          try {
            await uploadOne(file, folderId);
            uploadStatuses.value[index] = "success";
            succeeded++;
          } catch {
            uploadStatuses.value[index] = "error";
            failed.push(file.name);
          }
        }
      }
      const workerCount = Math.min(UPLOAD_CONCURRENCY, filesToUpload.length);
      await Promise.all(Array.from({ length: workerCount }, worker));

      await loadItems();
      if (succeeded) {
        toast.add({
          title: `Uploaded ${succeeded} file${succeeded !== 1 ? "s" : ""}`,
          color: "success",
        });
      }
      if (failed.length) {
        toast.add({
          title: `Failed to upload ${failed.length} file${failed.length !== 1 ? "s" : ""}`,
          description: failed.join(", "),
          color: "error",
        });
      }
    } finally {
      uploading.value = false;
    }
  }

  // ── Download ───────────────────────────────────────────────────────────────
  async function downloadFile(file: FileItem) {
    const folderId = currentFolderId.value;
    try {
      const res = await sharedNativeFetch(
        `${folderBase}/${folderId}/files/${file.id}/content`,
      );
      if (!res.ok) throw new Error(`Download failed: ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      toast.add({
        title: "Download failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  }

  async function getDownloadUrl(fileId: string): Promise<string> {
    const folderId = currentFolderId.value;
    const res = await sharedNativeFetch(
      `${folderBase}/${folderId}/files/${fileId}/content`,
    );
    if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  // Direct content URL for the inline <video> player. A media element can't
  // send the share token in a header, so it travels as a `shareToken` query
  // param instead — this keeps native HTTP range requests (seeking) working,
  // unlike the blob-based getDownloadUrl which would buffer the whole file.
  // The token is refreshed first to maximise the playback window.
  async function getVideoUrl(fileId: string): Promise<string> {
    await refreshToken();
    const folderId = currentFolderId.value;
    return `${folderBase}/${folderId}/files/${fileId}/content?shareToken=${encodeURIComponent(currentToken)}`;
  }

  // Small WebP thumbnail for grid/list previews. The share access token must go
  // in a header, so it's a blob fetch rather than a direct <img src>, but the
  // payload is a fraction of the original — full-res is only fetched on preview.
  async function getThumbnailUrl(
    fileId: string,
    size?: number,
  ): Promise<string> {
    const folderId = currentFolderId.value;
    const query = size ? `?width=${size}&height=${size}` : "";
    const res = await sharedNativeFetch(
      `${folderBase}/${folderId}/files/${fileId}/thumbnail${query}`,
    );
    if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  // ── Move files / subfolders ────────────────────────────────────────────────

  async function moveFile(file: FileItem, targetFolderId: string) {
    const folderId = currentFolderId.value;
    await refreshToken();
    try {
      await $fetch<FileItem>(`${folderBase}/${folderId}/files/${file.id}`, {
        method: "PATCH",
        headers: { "X-Share-Access-Token": currentToken },
        body: { folderId: targetFolderId },
      });
      files.value = files.value.filter((f) => f.id !== file.id);
      toast.add({ title: `Moved ${file.filename}`, color: "success" });
    } catch (err: unknown) {
      if (isUnauthorized(err) && (await refreshToken())) {
        try {
          await $fetch<FileItem>(`${folderBase}/${folderId}/files/${file.id}`, {
            method: "PATCH",
            headers: { "X-Share-Access-Token": currentToken },
            body: { folderId: targetFolderId },
          });
          files.value = files.value.filter((f) => f.id !== file.id);
          toast.add({ title: `Moved ${file.filename}`, color: "success" });
          return;
        } catch {
          /* fall through to toast */
        }
      }
      toast.add({
        title: "Move failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  }

  async function moveSubfolder(folder: Folder, targetParentId: string) {
    await refreshToken();
    try {
      await $fetch<Folder>(`${folderBase}/${folder.id}`, {
        method: "PATCH",
        headers: { "X-Share-Access-Token": currentToken },
        body: { parentId: targetParentId },
      });
      folders.value = folders.value.filter((f) => f.id !== folder.id);
      toast.add({ title: `Moved "${folder.name}"`, color: "success" });
    } catch (err: unknown) {
      if (isUnauthorized(err) && (await refreshToken())) {
        try {
          await $fetch<Folder>(`${folderBase}/${folder.id}`, {
            method: "PATCH",
            headers: { "X-Share-Access-Token": currentToken },
            body: { parentId: targetParentId },
          });
          folders.value = folders.value.filter((f) => f.id !== folder.id);
          toast.add({ title: `Moved "${folder.name}"`, color: "success" });
          return;
        } catch {
          /* fall through to toast */
        }
      }
      toast.add({
        title: "Move failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  }

  /** Fetch subfolders for the move picker. parentId=null means share root. */
  async function fetchSharedChildren(
    parentId: string | null,
  ): Promise<Folder[]> {
    const id = parentId ?? config.rootFolderId;
    try {
      const page = await sharedFetch<FolderPage>(
        `${folderBase}/${id}/children`,
      );
      return page.items;
    } catch {
      return [];
    }
  }

  // ── Delete / Rename files ──────────────────────────────────────────────────

  async function deleteFile(file: FileItem) {
    const folderId = currentFolderId.value;
    deletingId.value = file.id;
    await refreshToken();
    try {
      const res = await sharedNativeFetch(
        `${folderBase}/${folderId}/files/${file.id}`,
        { method: "DELETE" },
      );
      if (!res.ok && res.status !== 204) {
        throw new Error(
          await responseErrorMessage(
            res,
            `Delete failed with status ${res.status}`,
          ),
        );
      }
      files.value = files.value.filter((f) => f.id !== file.id);
      toast.add({ title: `Deleted ${file.filename}`, color: "success" });
    } catch (err: unknown) {
      toast.add({
        title: "Delete failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    } finally {
      deletingId.value = null;
    }
  }

  async function renameFile(file: FileItem, newName: string) {
    const folderId = currentFolderId.value;
    await refreshToken();
    try {
      const updated = await $fetch<FileItem>(
        `${folderBase}/${folderId}/files/${file.id}`,
        {
          method: "PATCH",
          headers: { "X-Share-Access-Token": currentToken },
          body: { filename: newName },
        },
      );
      const idx = files.value.findIndex((f) => f.id === file.id);
      if (idx !== -1) files.value[idx] = updated;
    } catch (err: unknown) {
      if (isUnauthorized(err) && (await refreshToken())) {
        try {
          const updated = await $fetch<FileItem>(
            `${folderBase}/${folderId}/files/${file.id}`,
            {
              method: "PATCH",
              headers: { "X-Share-Access-Token": currentToken },
              body: { filename: newName },
            },
          );
          const idx = files.value.findIndex((f) => f.id === file.id);
          if (idx !== -1) files.value[idx] = updated;
          return;
        } catch {
          /* fall through to toast */
        }
      }
      toast.add({
        title: "Rename failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  }

  // ── Delete / Rename subfolders ─────────────────────────────────────────────

  async function deleteSubfolder(folder: Folder) {
    deletingId.value = folder.id;
    await refreshToken();
    try {
      const res = await sharedNativeFetch(`${folderBase}/${folder.id}`, {
        method: "DELETE",
      });
      if (!res.ok && res.status !== 204) {
        throw new Error(
          await responseErrorMessage(
            res,
            `Delete failed with status ${res.status}`,
          ),
        );
      }
      folders.value = folders.value.filter((f) => f.id !== folder.id);
      toast.add({ title: `Deleted "${folder.name}"`, color: "success" });
    } catch (err: unknown) {
      toast.add({
        title: "Delete failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    } finally {
      deletingId.value = null;
    }
  }

  async function renameSubfolder(folder: Folder, newName: string) {
    await refreshToken();
    try {
      const updated = await $fetch<Folder>(`${folderBase}/${folder.id}`, {
        method: "PATCH",
        headers: { "X-Share-Access-Token": currentToken },
        body: { name: newName },
      });
      const idx = folders.value.findIndex((f) => f.id === folder.id);
      if (idx !== -1) folders.value[idx] = updated;
    } catch (err: unknown) {
      if (isUnauthorized(err) && (await refreshToken())) {
        try {
          const updated = await $fetch<Folder>(`${folderBase}/${folder.id}`, {
            method: "PATCH",
            headers: { "X-Share-Access-Token": currentToken },
            body: { name: newName },
          });
          const idx = folders.value.findIndex((f) => f.id === folder.id);
          if (idx !== -1) folders.value[idx] = updated;
          return;
        } catch {
          /* fall through to toast */
        }
      }
      toast.add({
        title: "Rename failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  }

  // ── Init ───────────────────────────────────────────────────────────────────
  onMounted(loadItems);

  return {
    folders,
    files,
    folderStack,
    loading,
    loadingMore,
    deletingId,
    fileType,
    setFileType,
    currentFolderId,
    hasMoreFolders,
    hasMoreFiles,
    enterFolder,
    navigateTo,
    goRoot,
    loadItems,
    loadMoreFolders,
    loadMoreFiles,
    uploadFile,
    uploadFiles,
    uploading,
    uploadStatuses,
    downloadFile,
    getDownloadUrl,
    getVideoUrl,
    getThumbnailUrl,
    deleteFile,
    renameFile,
    moveFile,
    deleteSubfolder,
    renameSubfolder,
    moveSubfolder,
    fetchSharedChildren,
    formatBytes,
    formatDate,
  };
}
