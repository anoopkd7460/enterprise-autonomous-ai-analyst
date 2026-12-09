
import type {
  DocumentMetadata,
  DocumentListResponse,
  DocumentUploadResponse,
  DocumentDeleteResponse,
} from "@/types/document";

import {
  isRecord,
  isCount,
  isNonEmptyString,
} from "@/lib/response-validation";

import {
  isResourceId,
} from "@/lib/upload-validation";

export function isDocumentMetadata(
  value: unknown,
): value is DocumentMetadata {

  if (
    !isRecord(value) ||
    !isResourceId(value.resource_id) ||
    typeof value.can_delete !== "boolean" ||
    (
      value.access !== "owner" &&
      value.access !== "granted"
    )
  ) {
    return false;
  }

  if (value.status === "available") {

    return isNonEmptyString(
      value.filename,
      255,
    );

  }

  return (
    value.status === "unavailable" &&
    value.filename === null
  );
}

export function isDocumentListResponse(
  value: unknown,
): value is DocumentListResponse {

  if (
    !isRecord(value) ||
    !Array.isArray(value.documents) ||
    !isCount(value.limit) ||
    value.limit < 1 ||
    value.limit > 50 ||
    !isCount(value.offset) ||
    value.offset > 10_000 ||
    typeof value.has_more !== "boolean" ||
    value.documents.length > value.limit
  ) {
    return false;
  }

  if (
    !value.documents.every(
      isDocumentMetadata,
    )
  ) {
    return false;
  }

  return (
    new Set(
      value.documents.map(
        (document) =>
          document.resource_id,
      ),
    ).size === value.documents.length
  );
}

export function isDocumentUploadResponse(
  value: unknown,
): value is DocumentUploadResponse {

  return (
    isRecord(value) &&
    isResourceId(value.resource_id) &&
    isNonEmptyString(value.filename, 255) &&
    isCount(value.chunk_count) &&
    value.chunk_count > 0 &&
    value.chunk_count <= 1000 &&
    value.status === "indexed"
  );
}

export function isDocumentDeleteResponse(
  value: unknown,
): value is DocumentDeleteResponse {

  return (
    isRecord(value) &&
    isResourceId(value.resource_id) &&
    (
      value.status === "deleted" ||
      value.status === "cleanup_pending"
    )
  );
}
