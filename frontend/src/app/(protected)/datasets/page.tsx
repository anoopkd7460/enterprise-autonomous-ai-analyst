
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
  DatasetWorkspace,
} from "@/features/datasets/dataset-workspace";

export const metadata: Metadata = {
  title: "Datasets",
};

export default async function DatasetsPage() {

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

  return <DatasetWorkspace />;
}
