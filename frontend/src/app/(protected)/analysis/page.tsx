import type {
  Metadata,
} from "next";

import {
  redirect,
} from "next/navigation";

import {
  requireAuthenticatedUser,
} from "@/lib/server/current-user";

import {
  hasPermission,
} from "@/lib/permissions";

import {
  AnalysisWorkspace,
} from "@/features/analysis/analysis-workspace";

export const metadata: Metadata = {
  title: "AI Analyst Studio",
};

export default async function AnalysisPage() {
  const user =
    await requireAuthenticatedUser();

  if (
    !hasPermission(
      user.role,
      "run_analysis",
    )
  ) {
    redirect("/dashboard");
  }

  return <AnalysisWorkspace />;
}