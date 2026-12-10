import {
  authorizeApiRequest,
  authorizedApiError,
} from "@/lib/server/authorize-api";

import {
  parseAdminPagination,
  paginationQuery,
  parseAdminJson,
  requestAdmin,
  requireMatchingResponse,
} from "@/lib/server/admin-request";

import {
  isUserListResponse,
  isCreateUserInput,
  isManagedUser,
  normalizeAdminEmail,
  matchesPagination,
  projectUserList,
  projectManagedUser,
} from "@/lib/admin-validation";

import { jsonResponse } from "@/lib/server/http";

export const runtime = "nodejs";

const endpoint = "/api/v1/admin/users";

export async function GET(request: Request) {
  try {
    const { token } = await authorizeApiRequest(
      request,
      "manage_users",
    );

    const pagination = parseAdminPagination(request);

    const result = await requestAdmin(
      `${endpoint}?${paginationQuery(pagination)}`,
      {
        token,
        validate: isUserListResponse,
      },
    );

    requireMatchingResponse(
      matchesPagination(result, pagination),
    );

    return jsonResponse(projectUserList(result));
  } catch (error) {
    return authorizedApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { token } = await authorizeApiRequest(
      request,
      "manage_users",
    );

    const input = await parseAdminJson(
      request,
      isCreateUserInput,
    );

    const email = normalizeAdminEmail(input.email);
    const role = input.role ?? "viewer";

    const result = await requestAdmin(endpoint, {
      token,
      method: "POST",
      body: {
        email,
        password: input.password,
        role,
      },
      validate: isManagedUser,
    });

    requireMatchingResponse(
      result.email === email &&
      result.role === role &&
      result.is_active,
    );

    return jsonResponse(
      projectManagedUser(result),
      201,
    );
  } catch (error) {
    return authorizedApiError(error);
  }
}
