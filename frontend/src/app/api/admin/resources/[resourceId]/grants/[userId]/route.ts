import {
  authorizeApiRequest,
  authorizedApiError,
} from "@/lib/server/authorize-api";

import {
  requireAdminId,
  requestAdmin,
  requireMatchingResponse,
} from "@/lib/server/admin-request";

import {
  isManagedGrant,
  isRevokeGrantResponse,
  projectManagedGrant,
  projectRevokeGrant,
} from "@/lib/admin-validation";

import { jsonResponse } from "@/lib/server/http";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{
    resourceId: string;
    userId: string;
  }>;
}

export async function PUT(
  request: Request,
  context: RouteContext,
) {
  try {
    const { token } = await authorizeApiRequest(
      request,
      "manage_resources",
    );

    const params = await context.params;
    const resourceId = requireAdminId(params.resourceId);
    const userId = requireAdminId(params.userId);

    const result = await requestAdmin(
      `/api/v1/admin/resources/${resourceId}/grants/${userId}`,
      {
        token,
        method: "PUT",
        validate: isManagedGrant,
      },
    );

    requireMatchingResponse(
      result.resource_id === resourceId &&
      result.user_id === userId,
    );

    return jsonResponse(projectManagedGrant(result));
  } catch (error) {
    return authorizedApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: RouteContext,
) {
  try {
    const { token } = await authorizeApiRequest(
      request,
      "manage_resources",
    );

    const params = await context.params;
    const resourceId = requireAdminId(params.resourceId);
    const userId = requireAdminId(params.userId);

    const result = await requestAdmin(
      `/api/v1/admin/resources/${resourceId}/grants/${userId}`,
      {
        token,
        method: "DELETE",
        validate: isRevokeGrantResponse,
      },
    );

    requireMatchingResponse(
      result.resource_id === resourceId &&
      result.user_id === userId,
    );

    return jsonResponse(projectRevokeGrant(result));
  } catch (error) {
    return authorizedApiError(error);
  }
}
