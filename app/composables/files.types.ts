export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  ownerUserId: string;
  pathCache: string;
  createdAt: string;
  updatedAt: string;
  sharedWith?: string[]; // placeholder for future sharing feature
}

export interface FileItem {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: string; // BigInt serialised as string by the API
  folderId: string | null;
  ownerUserId: string;
  createdAt: string;
  updatedAt: string;
  sharedWith?: string[]; // placeholder for future sharing feature
}

export interface FolderStackEntry {
  id: string;
  name: string;
}

export interface FolderPage {
  items: Folder[];
  nextCursor: string | null;
}

export interface FilePage {
  items: FileItem[];
  nextCursor: string | null;
}

// Coarse file-type filter categories. Filtering happens server-side (the value
// is sent as a `type` query param); the frontend only needs labels/icons.
export type FileType =
  "all" | "image" | "video" | "audio" | "document" | "other";

// Per-file state while a batch upload (e.g. from the shared-folder verify
// dialog) is in flight, so the UI can show which of many files are done.
export type FileUploadStatus = "pending" | "uploading" | "success" | "error";

export const FILE_TYPE_OPTIONS: {
  value: FileType;
  label: string;
  icon: string;
}[] = [
  { value: "all", label: "All types", icon: "i-lucide-files" },
  { value: "image", label: "Images", icon: "i-lucide-image" },
  { value: "video", label: "Videos", icon: "i-lucide-film" },
  { value: "audio", label: "Audio", icon: "i-lucide-music" },
  { value: "document", label: "Documents", icon: "i-lucide-file-text" },
  { value: "other", label: "Other", icon: "i-lucide-file" },
];
