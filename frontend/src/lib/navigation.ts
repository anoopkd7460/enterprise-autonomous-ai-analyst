
import type {
  Permission,
  UserRole,
} from "@/types/auth";

import {
  hasPermission,
} from "@/lib/permissions";

export interface NavigationItem {
  label: string;
  href: string;
  permission: Permission;
  available: boolean;
}

const NAVIGATION_ITEMS: readonly NavigationItem[] = [
  {
    label: "Overview",
    href: "/dashboard",
    permission: "view_results",
    available: true,
  },
  {
    label: "AI Analyst",
    href: "/analysis",
    permission: "run_analysis",
    available: true,
  },
  {
    label: "Datasets",
    href: "/datasets",
    permission: "run_analysis",
    available: true,
  },
  {
    label: "Documents",
    href: "/documents",
    permission: "view_results",
    available: true,
  },
  {
    label: "Analytics",
    href: "/analytics",
    permission: "view_results",
    available: false,
  },
  {
    label: "Users",
    href: "/users",
    permission: "manage_users",
    available: false,
  },
  {
    label: "Resources",
    href: "/resources",
    permission: "manage_resources",
    available: false,
  },
];

export function getNavigationItems(
  role: UserRole,
): NavigationItem[] {
  return NAVIGATION_ITEMS.filter(
    (item) =>
      hasPermission(role, item.permission),
  );
}

export function isActiveNavigation(
  pathname: string,
  href: string,
): boolean {
  return (
    pathname === href ||
    pathname.startsWith(`${href}/`)
  );
}
