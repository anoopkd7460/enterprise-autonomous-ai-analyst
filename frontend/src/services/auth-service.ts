
import {
  apiRequest,
  ApiError,
} from "@/services/api-client";

import {
  isAuthenticatedUser,
} from "@/lib/auth-validation";

import type {
  AuthenticatedUser,
  LoginCredentials,
} from "@/types/auth";

interface AuthResponse {
  user: AuthenticatedUser;
}

function validateUserResponse(
  response: AuthResponse,
): AuthenticatedUser {
  if (!isAuthenticatedUser(response?.user)) {
    throw new ApiError(
      502,
      "Invalid authenticated user response.",
    );
  }

  return response.user;
}

export async function login(
  credentials: LoginCredentials,
): Promise<AuthenticatedUser> {
  const response = await apiRequest<AuthResponse>(
    "/api/auth/login",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(credentials),
    },
  );

  return validateUserResponse(response);
}

export async function getCurrentUser():
  Promise<AuthenticatedUser> {
  const response = await apiRequest<AuthResponse>(
    "/api/auth/me",
  );

  return validateUserResponse(response);
}

export async function logout(): Promise<void> {
  await apiRequest(
    "/api/auth/logout",
    {
      method: "POST",
    },
  );
}
