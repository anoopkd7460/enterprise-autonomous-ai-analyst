
import type {
  DocumentMetadata,
  DocumentListResponse,
  DocumentUploadResponse,
  DocumentDeleteResponse,
} from "@/types/document";

export function projectDocumentMetadata(
  document: DocumentMetadata,
): DocumentMetadata {
  return {
    resource_id: document.resource_id,
    filename: document.filename,
    status: document.status,
    access: document.access,
    can_delete: document.can_delete,
  };
}

export function projectDocumentList(
  response: DocumentListResponse,
): DocumentListResponse {
  return {
    documents: response.documents.map(
      projectDocumentMetadata,
    ),
    limit: response.limit,
    offset: response.offset,
    has_more: response.has_more,
  };
}

export function projectDocumentUpload(
  response: DocumentUploadResponse,
): DocumentUploadResponse {
  return {
    resource_id: response.resource_id,
    filename: response.filename,
    chunk_count: response.chunk_count,
    status: response.status,
  };
}

export function projectDocumentDelete(
  response: DocumentDeleteResponse,
): DocumentDeleteResponse {
  return {
    resource_id: response.resource_id,
    status: response.status,
  };
}
