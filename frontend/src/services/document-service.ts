
import {
  apiRequest,
  ApiError,
} from "@/services/api-client";

import type {
  DocumentListResponse,
  DocumentMetadata,
  DocumentUploadResponse,
  DocumentDeleteResponse,
} from "@/types/document";

import {
  isDocumentListResponse,
  isDocumentMetadata,
  isDocumentUploadResponse,
  isDocumentDeleteResponse,
} from "@/lib/document-validation";

import {
  isResourceId,
  validateUploadFile,
} from "@/lib/upload-validation";

const DOCUMENT_PATH =
  "/api/documents";

function getDocumentPath(
  resourceId: string,
): string {

  if (!isResourceId(resourceId)) {

    throw new ApiError(
      400,
      "Invalid document identifier.",
    );

  }

  return `${DOCUMENT_PATH}/${resourceId}`;
}

export async function fetchDocuments(
  limit = 20,
  offset = 0,
): Promise<DocumentListResponse> {

  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 50 ||
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > 10_000
  ) {
    throw new ApiError(
      400,
      "Invalid pagination parameters.",
    );
  }

  const params =
    new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });

  const response =
    await apiRequest<unknown>(
      `${DOCUMENT_PATH}?${params}`,
    );

  if (
    !isDocumentListResponse(response) ||
    response.limit !== limit ||
    response.offset !== offset
  ) {

    throw new ApiError(
      502,
      "Invalid document library response.",
    );

  }

  return response;
}

export async function fetchDocument(
  resourceId: string,
): Promise<DocumentMetadata> {

  const response =
    await apiRequest<unknown>(
      getDocumentPath(resourceId),
    );

  if (
    !isDocumentMetadata(response) ||
    response.resource_id !== resourceId
  ) {

    throw new ApiError(
      502,
      "Invalid document response.",
    );

  }

  return response;
}

export async function uploadBusinessDocument(
  file: File,
): Promise<DocumentUploadResponse> {

  const validationError =
    validateUploadFile(
      file,
      "document",
    );

  if (validationError) {

    throw new ApiError(
      400,
      validationError,
    );

  }

  const form =
    new FormData();

  form.set(
    "file",
    file,
    file.name,
  );

  const response =
    await apiRequest<unknown>(
      DOCUMENT_PATH,
      {
        method: "POST",
        body: form,
      },
    );

  if (
    !isDocumentUploadResponse(response)
  ) {

    throw new ApiError(
      502,
      "Invalid document upload response.",
    );

  }

  return response;
}

export async function removeBusinessDocument(
  resourceId: string,
): Promise<DocumentDeleteResponse> {

  const response =
    await apiRequest<unknown>(
      getDocumentPath(resourceId),
      {
        method: "DELETE",
      },
    );

  if (
    !isDocumentDeleteResponse(response) ||
    response.resource_id !== resourceId
  ) {

    throw new ApiError(
      502,
      "Invalid document deletion response.",
    );

  }

  return response;
}
