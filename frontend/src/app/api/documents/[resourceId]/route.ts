import {
  projectDocumentMetadata,
  projectDocumentDelete,
} from "@/lib/document-projection";


import {
  authorizeApiRequest,
  authorizedApiError,
} from "@/lib/server/authorize-api";

import {
  getDocument,
  deleteDocument,
} from "@/lib/server/document-service";

import {
  jsonResponse,
} from "@/lib/server/http";

export const runtime = "nodejs";

interface DocumentRouteContext {
  params: Promise<{
    resourceId: string;
  }>;
}

export async function GET(
  request: Request,
  context: DocumentRouteContext,
) {

  try {

    const { token } =
      await authorizeApiRequest(
        request,
        "view_results",
      );

    const { resourceId } =
      await context.params;

    const result =
      await getDocument(
        token,
        resourceId,
      );

    return jsonResponse(projectDocumentMetadata(result));

  } catch (error) {

    return authorizedApiError(error);

  }
}

export async function DELETE(
  request: Request,
  context: DocumentRouteContext,
) {

  try {

    const { token } =
      await authorizeApiRequest(
        request,
        "run_analysis",
      );

    const { resourceId } =
      await context.params;

    const result =
      await deleteDocument(
        token,
        resourceId,
      );

    return jsonResponse(
      projectDocumentDelete(result),

      result.status === "cleanup_pending"
        ? 202
        : 200,
    );

  } catch (error) {

    return authorizedApiError(error);

  }
}
