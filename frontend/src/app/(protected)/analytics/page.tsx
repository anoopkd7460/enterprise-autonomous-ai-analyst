import type { Metadata } from "next";

import { redirect } from "next/navigation";

import {
  requireAuthenticatedUser,
} from "@/lib/server/current-user";

import {
  hasPermission,
} from "@/lib/permissions";

import {
  AnalyticsWorkspace,
} from "@/features/analytics/analytics-workspace";

export const metadata: Metadata = {
  title: "Analytics",
};

export default async function AnalyticsPage() {
  const user = await requireAuthenticatedUser();

  if (
    !user.is_active ||
    !hasPermission(user.role, "run_analysis")
  ) {
    redirect("/dashboard");
  }

  return <AnalyticsWorkspace />;
}
