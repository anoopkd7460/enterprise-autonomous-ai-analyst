
import type {
  AuthenticatedUser,
  LoginCredentials,
  TokenResponse,
} from "@/types/auth";

import { isValidRole } from "@/lib/permissions";

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

export function parseLoginCredentials(
  value: unknown,
): LoginCredentials | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    typeof value.email !== "string" ||
    typeof value.password !== "string"
  ) {
    return null;
  }

  const email = value.email.trim().toLowerCase();

  if (
    email.length === 0 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    value.password.length === 0 ||
    value.password.length > 1024
  ) {
    return null;
  }

  return {
    email,
    password: value.password,
  };
}

export function isTokenResponse(
  value: unknown,
): value is TokenResponse {
  return (
    isRecord(value) &&
    typeof value.access_token === "string" &&
    value.access_token.length > 0 &&
    value.access_token.length <= 3500 &&
    typeof value.token_type === "string" &&
    value.token_type.toLowerCase() === "bearer"
  );
}

export function isAuthenticatedUser(
  value: unknown,
): value is AuthenticatedUser {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.email === "string" &&
    value.email.length > 0 &&
    value.is_active === true &&
    isValidRole(value.role)
  );
}

export function isTrustedOrigin(
  origin: string | null,
  trustedOrigin: string,
): boolean {
  return origin !== null && origin === trustedOrigin;
}
