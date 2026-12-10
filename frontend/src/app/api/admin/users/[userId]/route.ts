import {
  authorizeApiRequest,
  authorizedApiError,
} from "@/lib/server/authorize-api";

import {
  requireAdminId,
  parseAdminJson,
  requestAdmin,
  requireMatchingResponse,
} from "@/lib/server/admin-request";

import {
  isUpdateUserInput,
  isManagedUser,
  projectManagedUser,
} from "@/lib/admin-validation";

import { BackendError } from "@/lib/server/backend-client";
import { jsonResponse } from "@/lib/server/http";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ userId: string }>;
}

export async function PATCH(
  request: Request,
  context: RouteContext,
) {
  try {
    const { token, user } = await authorizeApiRequest(
      request,
      "manage_users",
    );

    const { userId } = await context.params;
    const id = requireAdminId(userId);

    const input = await parseAdminJson(
      request,
      isUpdateUserInput,
    );

    if (
      id === user.id &&
      (
        input.is_active === false ||
        (
          input.role !== undefined &&
          input.role !== "admin"
        )
      )
    ) {
      throw new BackendError(
        409,
        "You cannot deactivate or demote your own account.",
      );
    }

    const result = await requestAdmin(
      `/api/v1/admin/users/${id}`,
      {
        token,
        method: "PATCH",
        body: input,
        validate: isManagedUser,
      },
    );

    requireMatchingResponse(
      result.id === id &&
      (
        input.role === undefined ||
        result.role === input.role
      ) &&
      (
        input.is_active === undefined ||
        result.is_active === input.is_active
      ),
    );

    return jsonResponse(projectManagedUser(result));
  } catch (error) {
    return authorizedApiError(error);
  }
}
