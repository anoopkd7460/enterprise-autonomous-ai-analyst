
"use client";

import {
  AdminNavigation,
} from "@/components/layout/admin-navigation";

import {
  getWorkspaceNavigationItems,
} from "@/lib/admin-navigation";


import Link from "next/link";

import {
  usePathname,
} from "next/navigation";

import {
  BrandLogo,
} from "@/components/shared/brand-logo";

import {
  UserMenu,
} from "@/components/layout/user-menu";

import {
  MobileNavigation,
} from "@/components/layout/mobile-navigation";

import {
  isActiveNavigation,
} from "@/lib/navigation";

import {
  useAuth,
} from "@/hooks/use-auth";

export function AppHeader() {
  const { user } = useAuth();

  const pathname = usePathname();

  const items = getWorkspaceNavigationItems(user.role);

  return (
    <header className="sticky top-0 z-40 shrink-0 border-b bg-background/95 backdrop-blur-xl">
      <div className="workspace-container flex min-h-16 items-center justify-between gap-4 py-2">

        <div className="flex items-center gap-3">
          <MobileNavigation />

          <BrandLogo href="/dashboard" />
        </div>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-5 lg:flex xl:gap-7"
        >
          {items.map((item) => {
            const active = isActiveNavigation(
              pathname,
              item.href,
            );

            if (!item.available) {
              return (
                <span
                  key={item.href}
                  aria-disabled="true"
                  title="Available after implementation"
                  className="cursor-default whitespace-nowrap text-xs font-medium text-muted-foreground"
                >
                  {item.label}
                </span>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={
                  active ? "page" : undefined
                }
                className={`relative whitespace-nowrap py-2 text-sm font-medium transition-colors ${
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}

                {active && (
                  <span className="absolute inset-x-0 -bottom-1 h-0.5 rounded-full bg-primary" />
                )}
              </Link>
            );
          })}

          <AdminNavigation
            role={user.role}
          />

        </nav>

        <UserMenu />
      </div>
    </header>
  );
}
