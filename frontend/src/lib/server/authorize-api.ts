
import "server-only";

import type {
  AuthenticatedUser,
  Permission,
} from "@/types/auth";

import {
  BackendError,
} from "@/lib/server/backend-client";

import {
  getSessionToken,
  clearSession,
} from "@/lib/server/session";

import {
  fetchCurrentUser,
} from "@/lib/server/auth-service";

import {
  hasPermission,
} from "@/lib/permissions";

import {
  errorResponse,
  validateRequestOrigin,
} from "@/lib/server/http";

export interface AuthorizedApiContext {
  token: string;
  user: AuthenticatedUser;
}

export async function authorizeApiRequest(
  request: Request,
  permission: Permission,
): Promise<AuthorizedApiContext> {

  if (
    !["GET", "HEAD", "OPTIONS"].includes(
      request.method,
    )
  ) {

    validateRequestOrigin(request);

  }

  const token =
    await getSessionToken();

  if (!token) {

    throw new BackendError(
      401,
      "Authentication is required.",
    );

  }

  const user =
    await fetchCurrentUser(token);

  if (
    !user.is_active ||
    !hasPermission(
      user.role,
      permission,
    )
  ) {

    throw new BackendError(
      403,
      "This operation is not permitted.",
    );

  }

  return {
    token,
    user,
  };
}

export async function authorizedApiError(
  error: unknown,
) {

  if (
    error instanceof BackendError &&
    error.status === 401
  ) {

    await clearSession();

  }

  return errorResponse(error);
}
