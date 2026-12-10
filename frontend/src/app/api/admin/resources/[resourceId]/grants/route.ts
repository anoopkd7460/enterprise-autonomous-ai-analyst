import {
  authorizeApiRequest,
  authorizedApiError,
} from "@/lib/server/authorize-api";

import {
  requireAdminId,
  parseAdminPagination,
  paginationQuery,
  requestAdmin,
  requireMatchingResponse,
} from "@/lib/server/admin-request";

import {
  isGrantListResponse,
  matchesPagination,
  projectGrantList,
} from "@/lib/admin-validation";

import { jsonResponse } from "@/lib/server/http";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ resourceId: string }>;
}

export async function GET(
  request: Request,
  context: RouteContext,
) {
  try {
    const { token } = await authorizeApiRequest(
      request,
      "manage_resources",
    );

    const { resourceId } = await context.params;
    const id = requireAdminId(resourceId);

    const pagination = parseAdminPagination(request);

    const result = await requestAdmin(
      `/api/v1/admin/resources/${id}/grants?${paginationQuery(pagination)}`,
      {
        token,
        validate: isGrantListResponse,
      },
    );

    requireMatchingResponse(
      result.resource_id === id &&
      matchesPagination(result, pagination),
    );

    return jsonResponse(projectGrantList(result));
  } catch (error) {
    return authorizedApiError(error);
  }
}
