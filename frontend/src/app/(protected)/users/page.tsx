import type { Metadata } from "next";
import { requireAdmin } from "@/lib/server/require-admin";
import { UsersWorkspace } from "@/features/admin/users-workspace";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "User management",
  robots: { index: false, follow: false },
};

export default async function UsersPage() {
  const admin = await requireAdmin();
  return <UsersWorkspace currentUserId={admin.id} />;
}
