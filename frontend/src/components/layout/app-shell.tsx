
import type {
  ReactNode,
} from "react";

import {
  AppHeader,
} from "@/components/layout/app-header";

import {
  AppFooter,
} from "@/components/layout/app-footer";

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground lg:h-dvh lg:overflow-hidden">

      <AppHeader />

      <div className="min-h-0 flex-1 lg:overflow-y-auto">
        {children}
      </div>

      <AppFooter variant="compact" />

    </div>
  );
}
