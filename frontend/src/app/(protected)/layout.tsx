import { AppShell } from "@/components/layout/app-shell";


import {
  Suspense,
  type ReactNode,
} from "react";

import {
  requireAuthenticatedUser,
} from "@/lib/server/current-user";

import {
  AuthProvider,
} from "@/features/auth/auth-provider";

async function AuthenticatedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user =
    await requireAuthenticatedUser();

  return (
    <AuthProvider initialUser={user}>
      <AppShell>
        {children}
      </AppShell>
    </AuthProvider>
  );
}

export default function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center">
          <p role="status">
            Verifying session...
          </p>
        </div>
      }
    >
      <AuthenticatedLayout>
        {children}
      </AuthenticatedLayout>
    </Suspense>
  );
}
