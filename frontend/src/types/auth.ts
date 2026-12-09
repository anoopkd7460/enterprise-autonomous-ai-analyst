
export type UserRole = "admin" | "analyst" | "viewer";

export type Permission =
  | "view_results"
  | "run_analysis"
  | "manage_users"
  | "manage_resources";

export interface AuthenticatedUser {
  id: string;
  email: string;
  is_active: boolean;
  role: UserRole;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
}
