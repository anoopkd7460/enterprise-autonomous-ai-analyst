import {
  apiRequest,
  ApiError,
} from "@/services/api-client";

import {
  isResourceId,
} from "@/lib/upload-validation";

import {
  ADMIN_PAGE_SIZE,
  isPagination,
  isCreateUserInput,
  isUpdateUserInput,
  isManagedUser,
  isUserListResponse,
  isResourceListResponse,
  isGrantListResponse,
  isManagedGrant,
  isRevokeGrantResponse,
  normalizeAdminEmail,
  matchesPagination,
  projectManagedUser,
  projectUserList,
  projectResourceList,
  projectGrantList,
  projectManagedGrant,
  projectRevokeGrant,
} from "@/lib/admin-validation";

import type {
  Pagination,
  CreateUserInput,
  UpdateUserInput,
  ManagedUser,
  UserListResponse,
  ResourceListResponse,
  GrantListResponse,
  ManagedGrant,
  RevokeGrantResponse,
} from "@/types/admin";

const base = "/api/admin";

const defaultPagination: Pagination = {
  limit: ADMIN_PAGE_SIZE,
  offset: 0,
};

function requireId(value: string): string {
  if (!isResourceId(value)) {
    throw new ApiError(400, "Invalid record identifier.");
  }

  return value;
}

function query(pagination: Pagination): string {
  if (!isPagination(pagination)) {
    throw new ApiError(400, "Invalid pagination.");
  }

  return new URLSearchParams({
    limit: String(pagination.limit),
    offset: String(pagination.offset),
  }).toString();
}

function jsonOptions(
  method: "POST" | "PATCH",
  body: object,
): RequestInit {
  return {
    method,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  };
}

function invalidResponse(): ApiError {
  return new ApiError(
    502,
    "Invalid administration response.",
  );
}

export async function listManagedUsers(
  pagination: Pagination = defaultPagination,
): Promise<UserListResponse> {
  const result = await apiRequest<unknown>(
    `${base}/users?${query(pagination)}`,
  );

  if (
    !isUserListResponse(result) ||
    !matchesPagination(result, pagination)
  ) {
    throw invalidResponse();
  }

  return projectUserList(result);
}

export async function createManagedUser(
  input: CreateUserInput,
): Promise<ManagedUser> {
  if (!isCreateUserInput(input)) {
    throw new ApiError(
      400,
      "Invalid account information.",
    );
  }

  const email = normalizeAdminEmail(input.email);
  const role = input.role ?? "viewer";

  const result = await apiRequest<unknown>(
    `${base}/users`,
    jsonOptions("POST", {
      email,
      password: input.password,
      role,
    }),
  );

  if (
    !isManagedUser(result) ||
    result.email !== email ||
    result.role !== role ||
    !result.is_active
  ) {
    throw invalidResponse();
  }

  return projectManagedUser(result);
}

export async function updateManagedUser(
  userId: string,
  input: UpdateUserInput,
): Promise<ManagedUser> {
  const id = requireId(userId);

  if (!isUpdateUserInput(input)) {
    throw new ApiError(
      400,
      "Invalid account update.",
    );
  }

  const result = await apiRequest<unknown>(
    `${base}/users/${id}`,
    jsonOptions("PATCH", input),
  );

  if (
    !isManagedUser(result) ||
    result.id !== id ||
    (
      input.role !== undefined &&
      result.role !== input.role
    ) ||
    (
      input.is_active !== undefined &&
      result.is_active !== input.is_active
    )
  ) {
    throw invalidResponse();
  }

  return projectManagedUser(result);
}

export async function listManagedResources(
  pagination: Pagination = defaultPagination,
): Promise<ResourceListResponse> {
  const result = await apiRequest<unknown>(
    `${base}/resources?${query(pagination)}`,
  );

  if (
    !isResourceListResponse(result) ||
    !matchesPagination(result, pagination)
  ) {
    throw invalidResponse();
  }

  return projectResourceList(result);
}

export async function listManagedGrants(
  resourceId: string,
  pagination: Pagination = defaultPagination,
): Promise<GrantListResponse> {
  const id = requireId(resourceId);

  const result = await apiRequest<unknown>(
    `${base}/resources/${id}/grants?${query(pagination)}`,
  );

  if (
    !isGrantListResponse(result) ||
    result.resource_id !== id ||
    !matchesPagination(result, pagination)
  ) {
    throw invalidResponse();
  }

  return projectGrantList(result);
}

export async function grantManagedResourceAccess(
  resourceId: string,
  userId: string,
): Promise<ManagedGrant> {
  requireId(resourceId);
  requireId(userId);

  const result = await apiRequest<unknown>(
    `${base}/resources/${resourceId}/grants/${userId}`,
    { method: "PUT" },
  );

  if (
    !isManagedGrant(result) ||
    result.resource_id !== resourceId ||
    result.user_id !== userId
  ) {
    throw invalidResponse();
  }

  return projectManagedGrant(result);
}

export async function revokeManagedResourceAccess(
  resourceId: string,
  userId: string,
): Promise<RevokeGrantResponse> {
  requireId(resourceId);
  requireId(userId);

  const result = await apiRequest<unknown>(
    `${base}/resources/${resourceId}/grants/${userId}`,
    { method: "DELETE" },
  );

  if (
    !isRevokeGrantResponse(result) ||
    result.resource_id !== resourceId ||
    result.user_id !== userId
  ) {
    throw invalidResponse();
  }

  return projectRevokeGrant(result);
}
