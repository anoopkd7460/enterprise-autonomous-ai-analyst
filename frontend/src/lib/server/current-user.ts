
import "server-only";

import { redirect } from "next/navigation";

import { getSessionToken } from "@/lib/server/session";
import { fetchCurrentUser } from "@/lib/server/auth-service";
import { BackendError } from "@/lib/server/backend-client";

import type { AuthenticatedUser } from "@/types/auth";

export async function getOptionalUser():
  Promise<AuthenticatedUser | null> {
  const token = await getSessionToken();

  if (!token) {
    return null;
  }

  try {
    return await fetchCurrentUser(token);
  } catch (error) {
    if (
      error instanceof BackendError &&
      error.status === 401
    ) {
      return null;
    }

    throw error;
  }
}

export async function requireAuthenticatedUser():
  Promise<AuthenticatedUser> {
  const user = await getOptionalUser();

  if (!user) {
    redirect("/login");
  }

  return user;
}
