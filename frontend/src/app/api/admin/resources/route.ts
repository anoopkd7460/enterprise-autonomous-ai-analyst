import {
  authorizeApiRequest,
  authorizedApiError,
} from "@/lib/server/authorize-api";

import {
  parseAdminPagination,
  paginationQuery,
  requestAdmin,
  requireMatchingResponse,
} from "@/lib/server/admin-request";

import {
  isResourceListResponse,
  matchesPagination,
  projectResourceList,
} from "@/lib/admin-validation";

import { jsonResponse } from "@/lib/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { token } = await authorizeApiRequest(
      request,
      "manage_resources",
    );

    const pagination = parseAdminPagination(request);

    const result = await requestAdmin(
      `/api/v1/admin/resources?${paginationQuery(pagination)}`,
      {
        token,
        validate: isResourceListResponse,
      },
    );

    requireMatchingResponse(
      matchesPagination(result, pagination),
    );

    return jsonResponse(projectResourceList(result));
  } catch (error) {
    return authorizedApiError(error);
  }
}
