
"use client";

import {
  createContext,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";

import {
  logout as logoutRequest,
} from "@/services/auth-service";

import {
  hasPermission,
} from "@/lib/permissions";

import type {
  AuthenticatedUser,
  Permission,
} from "@/types/auth";

export interface AuthContextValue {
  user: AuthenticatedUser;
  can: (permission: Permission) => boolean;
  logout: () => Promise<void>;
}

export const AuthContext =
  createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
  initialUser: AuthenticatedUser;
}

export function AuthProvider({
  children,
  initialUser,
}: AuthProviderProps) {
  const logout = useCallback(async () => {
    await logoutRequest();

    window.location.replace("/login");
  }, []);

  const can = useCallback(
    (permission: Permission) =>
      hasPermission(
        initialUser.role,
        permission,
      ),
    [initialUser.role],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: initialUser,
      can,
      logout,
    }),
    [initialUser, can, logout],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
