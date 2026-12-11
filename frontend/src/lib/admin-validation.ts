import type { UserRole } from "@/types/auth";

import type {
  CreateUserInput,
  UpdateUserInput,
  Pagination,
  ManagedUser,
  ManagedResource,
  ManagedGrant,
  UserListResponse,
  ResourceListResponse,
  GrantListResponse,
  RevokeGrantResponse,
} from "@/types/admin";

import {
  isRecord,
  isCount,
  isNonEmptyString,
} from "@/lib/response-validation";

import {
  isResourceId,
} from "@/lib/upload-validation";

export const ADMIN_PAGE_SIZE = 20;
export const MAX_ADMIN_OFFSET = 10_000;
export const MAX_ADMIN_REQUEST_BYTES = 16 * 1024;

export function isAdminRole(
  value: unknown,
): value is UserRole {
  return (
    value === "admin" ||
    value === "analyst" ||
    value === "viewer"
  );
}

export function normalizeAdminEmail(
  email: string,
): string {
  return email.trim().toLowerCase();
}

function isEmail(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length > 254 ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return false;
  }

  const normalized = normalizeAdminEmail(value);
  const parts = normalized.split("@");

  return (
    parts.length === 2 &&
    parts[0].length > 0 &&
    parts[1].length > 0 &&
    parts[1].includes(".") &&
    !/\s/.test(normalized)
  );
}

function isTimestamp(value: unknown): boolean {
  return (
    isNonEmptyString(value, 64) &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

export function isCreateUserInput(
  value: unknown,
): value is CreateUserInput {
  if (!isRecord(value)) {
    return false;
  }

  return (
    Object.keys(value).every(
      (key) => ["email", "password", "role"].includes(key),
    ) &&
    isEmail(value.email) &&
    typeof value.password === "string" &&
    Array.from(value.password).length >= 12 &&
    Array.from(value.password).length <= 1024 &&
    (
      value.role === undefined ||
      isAdminRole(value.role)
    )
  );
}

export function isUpdateUserInput(
  value: unknown,
): value is UpdateUserInput {
  if (!isRecord(value)) {
    return false;
  }

  const keys = Object.keys(value);

  return (
    keys.length > 0 &&
    keys.every(
      (key) => key === "role" || key === "is_active",
    ) &&
    (
      !keys.includes("role") ||
      isAdminRole(value.role)
    ) &&
    (
      !keys.includes("is_active") ||
      typeof value.is_active === "boolean"
    )
  );
}

export function isPagination(
  value: unknown,
): value is Pagination {
  return (
    isRecord(value) &&
    isCount(value.limit) &&
    value.limit >= 1 &&
    value.limit <= 50 &&
    isCount(value.offset) &&
    value.offset <= MAX_ADMIN_OFFSET
  );
}

export function isManagedUser(
  value: unknown,
): value is ManagedUser {
  return (
    isRecord(value) &&
    isResourceId(value.id) &&
    isEmail(value.email) &&
    isAdminRole(value.role) &&
    typeof value.is_active === "boolean" &&
    isTimestamp(value.created_at)
  );
}

export function isManagedResource(
  value: unknown,
): value is ManagedResource {
  return (
    isRecord(value) &&
    isResourceId(value.id) &&
    (
      value.resource_type === "sql_table" ||
      value.resource_type === "source" ||
      value.resource_type === "document" ||
      value.resource_type === "dataset"
    ) &&
    isNonEmptyString(value.name, 512) &&
    isResourceId(value.owner_id) &&
    isEmail(value.owner_email) &&
    isCount(value.grant_count)
  );
}

export function isManagedGrant(
  value: unknown,
): value is ManagedGrant {
  return (
    isRecord(value) &&
    isResourceId(value.resource_id) &&
    isResourceId(value.user_id) &&
    isEmail(value.user_email) &&
    isAdminRole(value.user_role) &&
    typeof value.user_is_active === "boolean"
  );
}

function isPage(
  value: unknown,
  field: string,
  validate: (item: unknown) => boolean,
  identity: string,
): boolean {
  if (
    !isRecord(value) ||
    !isPagination(value) ||
    typeof value.has_more !== "boolean"
  ) {
    return false;
  }

  const items = value[field];

  return (
    Array.isArray(items) &&
    items.length <= value.limit &&
    items.every(validate) &&
    (
      !value.has_more ||
      items.length === value.limit
    ) &&
    new Set(
      items.map((item) => item[identity]),
    ).size === items.length
  );
}

export function isUserListResponse(
  value: unknown,
): value is UserListResponse {
  return isPage(value, "users", isManagedUser, "id");
}

export function isResourceListResponse(
  value: unknown,
): value is ResourceListResponse {
  return isPage(value, "resources", isManagedResource, "id");
}

export function isGrantListResponse(
  value: unknown,
): value is GrantListResponse {
  return (
    isRecord(value) &&
    isResourceId(value.resource_id) &&
    isPage(value, "grants", isManagedGrant, "user_id") &&
    Array.isArray(value.grants) &&
    value.grants.every(
      (grant) => grant.resource_id === value.resource_id,
    )
  );
}

export function isRevokeGrantResponse(
  value: unknown,
): value is RevokeGrantResponse {
  return (
    isRecord(value) &&
    isResourceId(value.resource_id) &&
    isResourceId(value.user_id) &&
    typeof value.revoked === "boolean"
  );
}

export function projectManagedUser(
  user: ManagedUser,
): ManagedUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    is_active: user.is_active,
    created_at: user.created_at,
  };
}

export function projectManagedResource(
  resource: ManagedResource,
): ManagedResource {
  return {
    id: resource.id,
    resource_type: resource.resource_type,
    name: resource.name,
    owner_id: resource.owner_id,
    owner_email: resource.owner_email,
    grant_count: resource.grant_count,
  };
}

export function projectManagedGrant(
  grant: ManagedGrant,
): ManagedGrant {
  return {
    resource_id: grant.resource_id,
    user_id: grant.user_id,
    user_email: grant.user_email,
    user_role: grant.user_role,
    user_is_active: grant.user_is_active,
  };
}

export function projectUserList(
  response: UserListResponse,
): UserListResponse {
  return {
    users: response.users.map(projectManagedUser),
    limit: response.limit,
    offset: response.offset,
    has_more: response.has_more,
  };
}

export function projectResourceList(
  response: ResourceListResponse,
): ResourceListResponse {
  return {
    resources: response.resources.map(projectManagedResource),
    limit: response.limit,
    offset: response.offset,
    has_more: response.has_more,
  };
}

export function projectGrantList(
  response: GrantListResponse,
): GrantListResponse {
  return {
    resource_id: response.resource_id,
    grants: response.grants.map(projectManagedGrant),
    limit: response.limit,
    offset: response.offset,
    has_more: response.has_more,
  };
}

export function projectRevokeGrant(
  response: RevokeGrantResponse,
): RevokeGrantResponse {
  return {
    resource_id: response.resource_id,
    user_id: response.user_id,
    revoked: response.revoked,
  };
}

export function matchesPagination(
  actual: Pagination,
  expected: Pagination,
): boolean {
  return (
    actual.limit === expected.limit &&
    actual.offset === expected.offset
  );
}
