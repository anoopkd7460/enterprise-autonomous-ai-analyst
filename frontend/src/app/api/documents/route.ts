import {
  projectDocumentList,
  projectDocumentUpload,
} from "@/lib/document-projection";

import {
  authorizeApiRequest,
  authorizedApiError,
} from "@/lib/server/authorize-api";

import {
  BackendError,
} from "@/lib/server/backend-client";

import {
  parseFileUpload,
} from "@/lib/server/upload-request";

import {
  listDocuments,
  uploadDocument,
} from "@/lib/server/document-service";

import {
  jsonResponse,
} from "@/lib/server/http";

export const runtime = "nodejs";

function readPagination(
  request: Request,
) {
  const params =
    new URL(request.url).searchParams;

  for (const key of params.keys()) {
    if (
      key !== "limit" &&
      key !== "offset"
    ) {
      throw new BackendError(
        400,
        "Invalid pagination parameters.",
      );
    }
  }

  if (
    params.getAll("limit").length > 1 ||
    params.getAll("offset").length > 1
  ) {
    throw new BackendError(
      400,
      "Duplicate pagination parameters.",
    );
  }

  const rawLimit =
    params.get("limit") ?? "20";

  const rawOffset =
    params.get("offset") ?? "0";

  if (
    !/^\d+$/.test(rawLimit) ||
    !/^\d+$/.test(rawOffset)
  ) {
    throw new BackendError(
      400,
      "Invalid pagination parameters.",
    );
  }

  return {
    limit: Number(rawLimit),
    offset: Number(rawOffset),
  };
}

export async function GET(
  request: Request,
) {
  try {
    const { token } =
      await authorizeApiRequest(
        request,
        "view_results",
      );

    const {
      limit,
      offset,
    } = readPagination(request);

    const result =
      await listDocuments(
        token,
        limit,
        offset,
      );

    return jsonResponse(projectDocumentList(result));

  } catch (error) {
    return authorizedApiError(error);
  }
}

export async function POST(
  request: Request,
) {
  try {
    const { token } =
      await authorizeApiRequest(
        request,
        "run_analysis",
      );

    const form =
      await parseFileUpload(
        request,
        "document",
      );

    const result =
      await uploadDocument(
        token,
        form,
      );

    return jsonResponse(projectDocumentUpload(result), 201);

  } catch (error) {
    return authorizedApiError(error);
  }
}
