import "server-only";

import { redirect } from "next/navigation";

import {
  requireAuthenticatedUser,
} from "@/lib/server/current-user";

import type {
  AuthenticatedUser,
} from "@/types/auth";

export async function requireAdmin():
  Promise<AuthenticatedUser> {

  const user =
    await requireAuthenticatedUser();

  if (
    !user.is_active ||
    user.role !== "admin"
  ) {
    redirect("/dashboard");
  }

  return user;
}