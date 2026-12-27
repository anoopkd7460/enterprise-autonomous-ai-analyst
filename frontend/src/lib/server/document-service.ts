
import "server-only";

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
  BackendError,
} from "@/lib/server/backend-client";

import {
  isResourceId,
} from "@/lib/upload-validation";

import {
  requestResource,
} from "@/lib/server/resource-client";

const DOCUMENT_PATH =
  "/api/v1/documents";

function getDocumentPath(
  resourceId: string,
): string {

  if (!isResourceId(resourceId)) {

    throw new BackendError(
      404,
      "Document not found.",
    );

  }

  return `${DOCUMENT_PATH}/${resourceId}`;
}

export async function listDocuments(
  token: string,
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

    throw new BackendError(
      400,
      "Invalid pagination parameters.",
    );

  }

  const params =
    new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });

  const result = await requestResource(
    `${DOCUMENT_PATH}?${params}`,
    {
      token,
      validate: isDocumentListResponse,
      timeoutMs: 30_000,
    },
  );

  if (
    result.limit !== limit ||
    result.offset !== offset
  ) {
    throw new BackendError(
      502,
      "Invalid document pagination response.",
    );
  }

  return result;
}

export async function getDocument(
  token: string,
  resourceId: string,
): Promise<DocumentMetadata> {

  const result =
    await requestResource(
      getDocumentPath(resourceId),
      {
        token,
        validate: isDocumentMetadata,
      },
    );

  if (
    result.resource_id !== resourceId
  ) {

    throw new BackendError(
      502,
      "Invalid document response.",
    );

  }

  return result;
}

export async function uploadDocument(
  token: string,
  form: FormData,
): Promise<DocumentUploadResponse> {

  return requestResource(
    DOCUMENT_PATH,
    {
      token,
      method: "POST",
      body: form,
      timeoutMs: 120_000,
      validate: isDocumentUploadResponse,
    },
  );
}

export async function deleteDocument(
  token: string,
  resourceId: string,
): Promise<DocumentDeleteResponse> {

  const result =
    await requestResource(
      getDocumentPath(resourceId),
      {
        token,
        method: "DELETE",
        validate: isDocumentDeleteResponse,
        timeoutMs: 60_000,
      },
    );

  if (
    result.resource_id !== resourceId
  ) {

    throw new BackendError(
      502,
      "Invalid document response.",
    );

  }

  return result;
}
