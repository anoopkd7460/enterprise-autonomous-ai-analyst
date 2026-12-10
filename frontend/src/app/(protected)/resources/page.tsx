import type { Metadata } from "next";
import { requireAdmin } from "@/lib/server/require-admin";
import { ResourcesWorkspace } from "@/features/admin/resources-workspace";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Resource management",
  robots: { index: false, follow: false },
};

export default async function ResourcesPage() {
  await requireAdmin();
  return <ResourcesWorkspace />;
}
