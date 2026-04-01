export interface Folder {
  id: string
  name: string
  parentId: string | null
  ownerUserId: string
  pathCache: string
  createdAt: string
  updatedAt: string
  sharedWith?: string[] // placeholder for future sharing feature
}

export interface FileItem {
  id: string
  filename: string
  contentType: string
  sizeBytes: string // BigInt serialised as string by the API
  folderId: string | null
  ownerUserId: string
  createdAt: string
  updatedAt: string
  sharedWith?: string[] // placeholder for future sharing feature
}

export interface FolderStackEntry {
  id: string
  name: string
}

export interface FolderPage {
  items: Folder[]
  nextCursor: string | null
}

export interface FilePage {
  items: FileItem[]
  nextCursor: string | null
}

export interface UploadSession {
  uploadId: string
  signedUploadUrl: string
  requiredHeaders: Record<string, string>
}
