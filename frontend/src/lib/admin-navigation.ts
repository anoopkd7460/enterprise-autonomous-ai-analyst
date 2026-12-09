import type {
  UserRole,
} from "@/types/auth";

import {
  getNavigationItems,
} from "@/lib/navigation";

export interface AdminNavigationItem {
  label: string;
  href: string;
  available: boolean;
}

const ADMINISTRATION_ROUTES = new Set([
  "/users",
  "/resources",
  "/admin/architecture",
]);

const ADMIN_ITEMS: readonly AdminNavigationItem[] = [
  {
    label: "System architecture",
    href: "/admin/architecture",
    available: true,
  },
  {
    label: "User management",
    href: "/users",
    available: false,
  },
  {
    label: "Resource management",
    href: "/resources",
    available: false,
  },
];

export function getAdminNavigationItems(
  role: UserRole,
): AdminNavigationItem[] {
  return role === "admin"
    ? ADMIN_ITEMS.map((item) => ({ ...item }))
    : [];
}

export function getWorkspaceNavigationItems(
  role: UserRole,
) {
  return getNavigationItems(role).filter(
    (item) =>
      !ADMINISTRATION_ROUTES.has(item.href),
  );
}