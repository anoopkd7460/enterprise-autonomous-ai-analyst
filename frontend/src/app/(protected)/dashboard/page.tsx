import type { Metadata } from "next";

import {
  Suspense,
} from "react";

import {
  requireAuthenticatedUser,
} from "@/lib/server/current-user";

import {
  getBackendHealth,
} from "@/lib/server/health-service";

import {
  DashboardOverview,
} from "@/features/dashboard/dashboard-overview";

export const metadata: Metadata = {
  title: "Overview",
};

async function DashboardContent() {
  const user = await requireAuthenticatedUser();
  const health = await getBackendHealth();

  return (
    <DashboardOverview
      user={user}
      health={health}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="workspace-container py-16">
          <p
            role="status"
            className="text-sm text-muted-foreground"
          >
            Loading your workspace...
          </p>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
