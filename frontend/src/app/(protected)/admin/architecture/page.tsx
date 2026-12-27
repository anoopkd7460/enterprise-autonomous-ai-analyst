import type {
  Metadata,
} from "next";

import {
  requireAdmin,
} from "@/lib/server/require-admin";

import {
  ArchitectureWorkspace,
} from "@/features/admin/architecture-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Administration",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ArchitecturePage() {

  await requireAdmin();

  return <ArchitectureWorkspace />;
}