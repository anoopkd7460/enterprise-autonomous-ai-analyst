
import type { Permission, UserRole } from "@/types/auth";

const ROLE_PERMISSIONS: Readonly<
  Record<UserRole, readonly Permission[]>
> = {
  admin: [
    "view_results",
    "run_analysis",
    "manage_users",
    "manage_resources",
  ],
  analyst: [
    "view_results",
    "run_analysis",
  ],
  viewer: [
    "view_results",
  ],
};

export function hasPermission(
  role: UserRole,
  permission: Permission,
): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function isValidRole(
  value: unknown,
): value is UserRole {
  return (
    value === "admin" ||
    value === "analyst" ||
    value === "viewer"
  );
}
