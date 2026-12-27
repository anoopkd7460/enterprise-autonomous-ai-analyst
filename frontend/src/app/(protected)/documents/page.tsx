
import type { Metadata } from "next";

import { redirect } from "next/navigation";

import {
  requireAuthenticatedUser,
} from "@/lib/server/current-user";

import { hasPermission } from "@/lib/permissions";

import {
  DocumentWorkspace,
} from "@/features/documents/document-workspace";

export const metadata: Metadata = {
  title: "Documents",
};

export default async function DocumentsPage() {
  const user = await requireAuthenticatedUser();

  if (
    !user.is_active ||
    !hasPermission(user.role, "view_results")
  ) {
    redirect("/dashboard");
  }

  const canModify = hasPermission(
    user.role,
    "run_analysis",
  );

  return (
    <DocumentWorkspace canModify={canModify} />
  );
}
