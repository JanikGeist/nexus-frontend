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

export interface FileBrowserConfig {
  mode: "user" | "admin";
  userId?: string;
}

// How many files to upload at once, so a large batch overlaps requests
// instead of crawling through one strictly sequential upload at a time.
const UPLOAD_CONCURRENCY = 4;

// Builds the `?folderId=...&type=...` query string for a file listing request.
// `all` (the default filter) is omitted so the URL stays clean.
function fileQuery(folderId: string | null, type?: FileType): string {
  const params = new URLSearchParams();
  if (folderId) params.set("folderId", folderId);
  if (type && type !== "all") params.set("type", type);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

function buildUrls(config: FileBrowserConfig) {
  if (config.mode === "user") {
    return {
      rootFolders: () => "/api/files/folders/root",
      childFolders: (id: string) => `/api/files/folders/${id}/children`,
      files: (folderId: string | null, type?: FileType) =>
        `/api/files/files${fileQuery(folderId, type)}`,
      createFolder: () => "/api/files/folders",
      patchFolder: (id: string) => `/api/files/folders/${id}`,
      deleteFolder: (id: string) => `/api/files/folders/${id}`,
      downloadUrl: (id: string) => `/api/files/files/${id}/download-url`,
      folderZip: (id: string) => `/api/files/folders/${id}/download`,
      thumbnail: (id: string) => `/api/files/files/${id}/thumbnail`,
      patchFile: (id: string) => `/api/files/files/${id}`,
      deleteFile: (id: string) => `/api/files/files/${id}`,
      upload: () => "/api/files/uploads" as string | null,
      bulkDeleteFolders: () => "/api/files/folders/bulk" as string | null,
      bulkMoveFolders: () => "/api/files/folders/bulk/move" as string | null,
      bulkDeleteFiles: () => "/api/files/files/bulk" as string | null,
      bulkMoveFiles: () => "/api/files/files/bulk/move" as string | null,
    };
  }

  const uid = config.userId!;
  return {
    rootFolders: () => `/api/files/admin/users/${uid}/folders/root`,
    childFolders: (id: string) =>
      `/api/files/admin/users/${uid}/folders/${id}/children`,
    files: (folderId: string | null, type?: FileType) =>
      `/api/files/admin/users/${uid}/files${fileQuery(folderId, type)}`,
    createFolder: () => `/api/files/admin/users/${uid}/folders`,
    patchFolder: (id: string) => `/api/files/admin/folders/${id}`,
    deleteFolder: (id: string) => `/api/files/admin/folders/${id}`,
    downloadUrl: (id: string) => `/api/files/admin/files/${id}/download-url`,
    folderZip: (id: string) => `/api/files/admin/folders/${id}/download`,
    thumbnail: (id: string) => `/api/files/admin/files/${id}/thumbnail`,
    patchFile: (id: string) => `/api/files/admin/files/${id}`,
    deleteFile: (id: string) => `/api/files/admin/files/${id}`,
    upload: () => null as string | null,
    bulkDeleteFolders: () => null as string | null,
    bulkMoveFolders: () => null as string | null,
    bulkDeleteFiles: () => null as string | null,
    bulkMoveFiles: () => null as string | null,
  };
}

export function formatBytes(bytes: string | number): string {
  const n = Number(bytes);
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function useFileBrowser(config: FileBrowserConfig) {
  const urls = buildUrls(config);
  const toast = useToast();

  // ── State ──────────────────────────────────────────────────────────────────
  const folders = ref<Folder[]>([]);
  const files = ref<FileItem[]>([]);
  const folderStack = ref<FolderStackEntry[]>([]);
  const loading = ref(false);
  const loadingMore = ref(false);
  const uploading = ref(false);
  // Per-file status for the batch currently in `uploadFiles`, indexed the same
  // as the array passed in, so the confirm dialog can show live progress.
  const uploadStatuses = ref<FileUploadStatus[]>([]);
  const creatingFolder = ref(false);
  const deletingId = ref<string | null>(null);

  // Internal pagination cursors
  const folderCursor = ref<string | null>(null);
  const fileCursor = ref<string | null>(null);

  // View preference — persisted to localStorage
  const view = ref<"list" | "grid" | "gallery">(
    import.meta.client
      ? ((localStorage.getItem("files:view") as "list" | "grid" | "gallery") ??
          "list")
      : "list",
  );
  watch(view, (v) => {
    if (import.meta.client) localStorage.setItem("files:view", v);
  });

  // File-type filter — persisted to localStorage; applied server-side
  const fileType = ref<FileType>(
    import.meta.client
      ? ((localStorage.getItem("files:type") as FileType) ?? "all")
      : "all",
  );
  watch(fileType, (v) => {
    if (import.meta.client) localStorage.setItem("files:type", v);
  });

  // Change the filter and reload the current folder from the server.
  function setFileType(t: FileType) {
    if (t === fileType.value) return;
    fileType.value = t;
    loadItems();
  }

  // ── Computed ───────────────────────────────────────────────────────────────
  const currentFolderId = computed(() => folderStack.value.at(-1)?.id ?? null);
  const hasMoreFolders = computed(() => folderCursor.value !== null);
  const hasMoreFiles = computed(() => fileCursor.value !== null);
  const canUpload = computed(() => urls.upload() !== null);

  // ── Load ───────────────────────────────────────────────────────────────────
  async function loadItems() {
    loading.value = true;
    folderCursor.value = null;
    fileCursor.value = null;
    try {
      const folderId = currentFolderId.value;
      const [fp, filep] = await Promise.all([
        $fetch<FolderPage>(
          folderId ? urls.childFolders(folderId) : urls.rootFolders(),
        ),
        $fetch<FilePage>(urls.files(folderId, fileType.value)),
      ]);
      folders.value = fp.items;
      folderCursor.value = fp.nextCursor;
      files.value = filep.items;
      fileCursor.value = filep.nextCursor;
    } catch (err: unknown) {
      toast.add({
        title: "Failed to load",
        description: apiErrorMessage(err),
        color: "error",
      });
    } finally {
      loading.value = false;
    }
  }

  async function loadMoreFolders() {
    if (!folderCursor.value) return;
    loadingMore.value = true;
    try {
      const folderId = currentFolderId.value;
      const url = folderId ? urls.childFolders(folderId) : urls.rootFolders();
      const fp = await $fetch<FolderPage>(
        `${url}?cursor=${folderCursor.value}`,
      );
      folders.value.push(...fp.items);
      folderCursor.value = fp.nextCursor;
    } catch (err: unknown) {
      toast.add({
        title: "Failed to load more folders",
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
      const base = urls.files(folderId, fileType.value);
      const sep = base.includes("?") ? "&" : "?";
      const filep = await $fetch<FilePage>(
        `${base}${sep}cursor=${fileCursor.value}`,
      );
      files.value.push(...filep.items);
      fileCursor.value = filep.nextCursor;
    } catch (err: unknown) {
      toast.add({
        title: "Failed to load more files",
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

  // ── Create folder ──────────────────────────────────────────────────────────
  async function createFolder(name: string) {
    creatingFolder.value = true;
    try {
      await $fetch(urls.createFolder(), {
        method: "POST",
        body: {
          name: name.trim(),
          ...(currentFolderId.value ? { parentId: currentFolderId.value } : {}),
        },
      });
      await loadItems();
      toast.add({ title: "Folder created", color: "success" });
    } catch (err: unknown) {
      toast.add({
        title: "Create failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    } finally {
      creatingFolder.value = false;
    }
  }

  // ── Upload ─────────────────────────────────────────────────────────────────
  async function uploadOne(
    file: File,
    uploadUrl: string,
    folderId: string | null,
  ): Promise<void> {
    const qs = new URLSearchParams({ filename: file.name });
    if (folderId) qs.set("folderId", folderId);

    const response = await fetch(`${uploadUrl}?${qs.toString()}`, {
      method: "POST",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        "Content-Length": String(file.size),
      },
      body: file,
    });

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
   * in `uploadStatuses` so a batch shows live progress and a single summary
   * toast at the end instead of one toast per file.
   */
  async function uploadFiles(filesToUpload: File[]) {
    const uploadUrlOrNull = urls.upload();
    if (!uploadUrlOrNull || !filesToUpload.length) return;
    const uploadUrl: string = uploadUrlOrNull;

    const folderId = currentFolderId.value;
    uploading.value = true;
    uploadStatuses.value = filesToUpload.map(() => "pending");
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
            await uploadOne(file, uploadUrl, folderId);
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
    try {
      const { downloadUrl } = await $fetch<{ downloadUrl: string }>(
        urls.downloadUrl(file.id),
      );
      window.open(downloadUrl, "_blank");
    } catch (err: unknown) {
      toast.add({
        title: "Download failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  }

  async function getDownloadUrl(id: string): Promise<string> {
    const { downloadUrl } = await $fetch<{ downloadUrl: string }>(
      urls.downloadUrl(id),
    );
    return downloadUrl;
  }

  // Streams the folder's contents as a zip. The endpoint is cookie-authed and
  // sets Content-Disposition: attachment, so following a link downloads it —
  // no blob round-trip (the zip is never held in memory). A same-tab link with
  // `download` rather than window.open: no popup blocker, and a failed request
  // shows as a failed download instead of a tab full of error JSON.
  function downloadFolderZip(folder: Folder) {
    const link = document.createElement("a");
    link.href = urls.folderZip(folder.id);
    link.download = `${folder.name}.zip`;
    link.click();
  }

  // Thumbnails are cookie-authed same-origin URLs, so <img> can load them
  // directly — no blob round-trip, and the browser caches them natively.
  function getThumbnailUrl(id: string, size?: number): Promise<string> {
    const query = size ? `?width=${size}&height=${size}` : "";
    return Promise.resolve(urls.thumbnail(id) + query);
  }

  // ── Delete ─────────────────────────────────────────────────────────────────
  async function deleteFile(file: FileItem) {
    deletingId.value = file.id;
    try {
      await $fetch(urls.deleteFile(file.id), { method: "DELETE" });
      await loadItems();
      toast.add({ title: `Deleted "${file.filename}"`, color: "success" });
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

  async function deleteFolder(folder: Folder, recursive = false) {
    deletingId.value = folder.id;
    try {
      const url = recursive
        ? `${urls.deleteFolder(folder.id)}?recursive=true`
        : urls.deleteFolder(folder.id);
      await $fetch(url, { method: "DELETE" });
      await loadItems();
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

  // ── Move ───────────────────────────────────────────────────────────────────
  async function moveFile(file: FileItem, targetFolderId: string | null) {
    try {
      await $fetch(urls.patchFile(file.id), {
        method: "PATCH",
        body: { folderId: targetFolderId },
      });
      await loadItems();
      toast.add({ title: "File moved", color: "success" });
    } catch (err: unknown) {
      toast.add({
        title: "Move failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  }

  async function moveFolder(folder: Folder, targetParentId: string | null) {
    try {
      await $fetch(urls.patchFolder(folder.id), {
        method: "PATCH",
        body: { parentId: targetParentId },
      });
      await loadItems();
      toast.add({ title: "Folder moved", color: "success" });
    } catch (err: unknown) {
      toast.add({
        title: "Move failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  }

  async function fetchFolderChildren(
    parentId: string | null,
  ): Promise<Folder[]> {
    try {
      const url = parentId ? urls.childFolders(parentId) : urls.rootFolders();
      const page = await $fetch<FolderPage>(url);
      return page.items;
    } catch {
      return [];
    }
  }

  // ── Rename ─────────────────────────────────────────────────────────────────
  async function renameFile(file: FileItem, newName: string) {
    try {
      await $fetch(urls.patchFile(file.id), {
        method: "PATCH",
        body: { filename: newName.trim() },
      });
      await loadItems();
      toast.add({ title: "File renamed", color: "success" });
    } catch (err: unknown) {
      toast.add({
        title: "Rename failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  }

  async function renameFolder(folder: Folder, newName: string) {
    try {
      await $fetch(urls.patchFolder(folder.id), {
        method: "PATCH",
        body: { name: newName.trim() },
      });
      await loadItems();
      toast.add({ title: "Folder renamed", color: "success" });
    } catch (err: unknown) {
      toast.add({
        title: "Rename failed",
        description: apiErrorMessage(err),
        color: "error",
      });
    }
  }

  // ── Bulk operations ────────────────────────────────────────────────────────
  async function bulkDeleteFolders(ids: string[]): Promise<void> {
    const url = urls.bulkDeleteFolders();
    if (!url) return;
    await $fetch(url, { method: "DELETE", body: { ids } });
    await loadItems();
    toast.add({
      title: `Deleted ${ids.length} folder${ids.length !== 1 ? "s" : ""}`,
      color: "success",
    });
  }

  async function bulkDeleteFiles(ids: string[]): Promise<void> {
    const url = urls.bulkDeleteFiles();
    if (!url) return;
    await $fetch(url, { method: "DELETE", body: { ids } });
    await loadItems();
    toast.add({
      title: `Deleted ${ids.length} file${ids.length !== 1 ? "s" : ""}`,
      color: "success",
    });
  }

  async function bulkMoveFolders(
    ids: string[],
    parentId: string | null,
  ): Promise<void> {
    const url = urls.bulkMoveFolders();
    if (!url) return;
    await $fetch(url, { method: "PATCH", body: { ids, parentId } });
    await loadItems();
    toast.add({
      title: `Moved ${ids.length} folder${ids.length !== 1 ? "s" : ""}`,
      color: "success",
    });
  }

  async function bulkMoveFiles(
    ids: string[],
    folderId: string | null,
  ): Promise<void> {
    const url = urls.bulkMoveFiles();
    if (!url) return;
    await $fetch(url, { method: "PATCH", body: { ids, folderId } });
    await loadItems();
    toast.add({
      title: `Moved ${ids.length} file${ids.length !== 1 ? "s" : ""}`,
      color: "success",
    });
  }

  // ── Init ───────────────────────────────────────────────────────────────────
  onMounted(loadItems);

  return {
    // State
    folders,
    files,
    folderStack,
    loading,
    loadingMore,
    uploading,
    uploadStatuses,
    creatingFolder,
    deletingId,
    view,
    fileType,
    setFileType,
    canUpload,

    // Computed
    currentFolderId,
    hasMoreFolders,
    hasMoreFiles,

    // Navigation
    enterFolder,
    navigateTo,
    goRoot,

    // Load
    loadItems,
    loadMoreFolders,
    loadMoreFiles,

    // Mutations
    createFolder,
    uploadFiles,
    downloadFile,
    downloadFolderZip,
    getDownloadUrl,
    getThumbnailUrl,
    deleteFile,
    deleteFolder,
    renameFile,
    renameFolder,
    moveFile,
    moveFolder,
    fetchFolderChildren,
    bulkDeleteFolders,
    bulkDeleteFiles,
    bulkMoveFolders,
    bulkMoveFiles,
  };
}
