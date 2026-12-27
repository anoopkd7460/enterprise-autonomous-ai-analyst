import type { UserRole } from "@/types/auth";

export interface Pagination {
  limit: number;
  offset: number;
}

export interface PageMetadata extends Pagination {
  has_more: boolean;
}

export interface ManagedUser {
  id: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface CreateUserInput {
  email: string;
  password: string;
  role?: UserRole;
}

export interface UpdateUserInput {
  role?: UserRole;
  is_active?: boolean;
}

export interface UserListResponse extends PageMetadata {
  users: ManagedUser[];
}

export type ManagedResourceType =
  | "sql_table"
  | "source"
  | "document"
  | "dataset";

export interface ManagedResource {
  id: string;
  resource_type: ManagedResourceType;
  name: string;
  owner_id: string;
  owner_email: string;
  grant_count: number;
}

export interface ResourceListResponse extends PageMetadata {
  resources: ManagedResource[];
}

export interface ManagedGrant {
  resource_id: string;
  user_id: string;
  user_email: string;
  user_role: UserRole;
  user_is_active: boolean;
}

export interface GrantListResponse extends PageMetadata {
  resource_id: string;
  grants: ManagedGrant[];
}

export interface RevokeGrantResponse {
  resource_id: string;
  user_id: string;
  revoked: boolean;
}
