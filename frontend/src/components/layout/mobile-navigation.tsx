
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
  useState,
} from "react";

import {
  Menu,
  X,
} from "lucide-react";

import {
  isActiveNavigation,
} from "@/lib/navigation";

import {
  useAuth,
} from "@/hooks/use-auth";

export function MobileNavigation() {
  const { user } = useAuth();

  const pathname = usePathname();

  const [open, setOpen] = useState(false);

  const items = getWorkspaceNavigationItems(user.role);

  return (
    <div className="relative lg:hidden">
      <button
        type="button"
        aria-label={
          open ? "Close navigation" : "Open navigation"
        }
        aria-expanded={open}
        aria-controls={open ? "mobile-navigation" : undefined}
        onClick={() => setOpen((value) => !value)}
        className="flex size-10 items-center justify-center rounded-xl border bg-card"
      >
        {open ? (
          <X className="size-5" />
        ) : (
          <Menu className="size-5" />
        )}
      </button>

      {open && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className="absolute left-0 top-full z-50 mt-3 w-56 rounded-2xl border bg-card p-2 shadow-lg"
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
                  className="flex items-center justify-between rounded-lg px-3 py-3 text-xs text-muted-foreground"
                >
                  {item.label}

                  <span className="text-[10px]">
                    Soon
                  </span>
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
                onClick={() => setOpen(false)}
                className={
                  active
                    ? "block rounded-lg bg-secondary px-3 py-3 text-sm font-semibold text-primary"
                    : "block rounded-lg px-3 py-3 text-sm hover:bg-muted"
                }
              >
                {item.label}
              </Link>
            );
          })}

          <AdminNavigation
            role={user.role}
            mobile
            onNavigate={() => setOpen(false)}
          />

        </nav>
      )}
    </div>
  );
}
