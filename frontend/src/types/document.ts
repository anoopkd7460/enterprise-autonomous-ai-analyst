export type DocumentStatus =
  | "available"
  | "unavailable";

export type DocumentAccess =
  | "owner"
  | "granted";

export interface DocumentMetadata {
  resource_id: string;
  filename: string | null;
  status: DocumentStatus;
  access: DocumentAccess;
  can_delete: boolean;
}

export interface DocumentListResponse {
  documents: DocumentMetadata[];
  limit: number;
  offset: number;
  has_more: boolean;
}

export interface DocumentUploadResponse {
  resource_id: string;
  filename: string;
  chunk_count: number;
  status: "indexed";
}

export interface DocumentDeleteResponse {
  resource_id: string;
  status:
    | "deleted"
    | "cleanup_pending";
}