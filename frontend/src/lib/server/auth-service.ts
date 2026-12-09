
import "server-only";

import {
  backendRequest,
  BackendError,
} from "@/lib/server/backend-client";

import {
  isAuthenticatedUser,
  isTokenResponse,
} from "@/lib/auth-validation";

import type {
  AuthenticatedUser,
  LoginCredentials,
  TokenResponse,
} from "@/types/auth";

export async function authenticate(
  credentials: LoginCredentials,
): Promise<TokenResponse> {
  const form = new URLSearchParams({
    username: credentials.email,
    password: credentials.password,
    grant_type: "password",
  });

  const response = await backendRequest(
    "/api/v1/auth/token",
    {
      method: "POST",
      headers: {
        "Content-Type":
          "application/x-www-form-urlencoded",
      },
      body: form,
    },
  );

  if (response.status === 401) {
    throw new BackendError(
      401,
      "Incorrect email or password.",
    );
  }

  if (!response.ok) {
    throw new BackendError(
      503,
      "Authentication service is unavailable.",
    );
  }

  const data: unknown =
    await response.json().catch(() => null);

  if (!isTokenResponse(data)) {
    throw new BackendError(
      502,
      "Invalid authentication response.",
    );
  }

  return data;
}

export async function fetchCurrentUser(
  token: string,
): Promise<AuthenticatedUser> {
  const response = await backendRequest(
    "/api/v1/auth/me",
    {
      method: "GET",
      token,
    },
  );

  if (response.status === 401) {
    throw new BackendError(
      401,
      "Session expired or invalid.",
    );
  }

  if (!response.ok) {
    throw new BackendError(
      503,
      "User profile service is unavailable.",
    );
  }

  const data: unknown =
    await response.json().catch(() => null);

  if (!isAuthenticatedUser(data)) {
    throw new BackendError(
      502,
      "Invalid user profile response.",
    );
  }

  return {
    id: data.id,
    email: data.email,
    is_active: data.is_active,
    role: data.role,
  };
}
