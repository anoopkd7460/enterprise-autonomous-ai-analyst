import type { ReactNode } from "react";

import { AppHeader } from "@/components/layout/app-header";

import { AppFooter } from "@/components/layout/app-footer";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">

      <AppHeader />

      <div className="min-w-0 flex-1">
        {children}
      </div>

      <AppFooter variant="full" />

    </div>
  );
}
