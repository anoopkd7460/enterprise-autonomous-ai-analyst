"use client";

import Link from "next/link";

import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import {
  usePathname,
} from "next/navigation";

import {
  ChevronDown,
  Database,
  Network,
  ShieldCheck,
  Users,
} from "lucide-react";

import {
  getAdminNavigationItems,
} from "@/lib/admin-navigation";

import {
  isActiveNavigation,
} from "@/lib/navigation";

import type {
  UserRole,
} from "@/types/auth";

interface AdminNavigationProps {
  role: UserRole;
  mobile?: boolean;
  onNavigate?: () => void;
}

const icons = {
  "/admin/architecture": Network,
  "/users": Users,
  "/resources": Database,
};

export function AdminNavigation({
  role,
  mobile = false,
  onNavigate,
}: AdminNavigationProps) {

  const pathname = usePathname();

  const [open, setOpen] =
    useState(false);

  const containerRef =
    useRef<HTMLDivElement>(null);

  const triggerRef =
    useRef<HTMLButtonElement>(null);

  const menuId = useId();

  const items =
    getAdminNavigationItems(role);

  const active = items.some(
    (item) =>
      isActiveNavigation(
        pathname,
        item.href,
      ),
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleOutsideClick(
      event: PointerEvent,
    ) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(
          event.target,
        )
      ) {
        setOpen(false);
      }
    }

    function handleEscape(
      event: KeyboardEvent,
    ) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick,
    );

    document.addEventListener(
      "keydown",
      handleEscape,
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick,
      );

      document.removeEventListener(
        "keydown",
        handleEscape,
      );
    };
  }, [open]);

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className="relative"
    >

      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={
          open ? menuId : undefined
        }
        onClick={() =>
          setOpen((value) => !value)
        }
        className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
          mobile ? "w-full" : ""
        } ${
          active || open
            ? "bg-secondary text-primary"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >

        <ShieldCheck
          className="size-4"
          aria-hidden="true"
        />

        Administration

        <ChevronDown
          aria-hidden="true"
          className={`size-3.5 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />

      </button>

      {open && (
        <div
          id={menuId}
          role="group"
          aria-label="Administration navigation"
          className={
            mobile
              ? "mt-2 space-y-1 border-l pl-2"
              : "absolute right-0 top-full z-50 mt-3 w-64 space-y-1 rounded-2xl border bg-card p-2 shadow-xl"
          }
        >

          <p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Administrator workspace
          </p>

          {items.map((item) => {

            const Icon =
              icons[
                item.href as keyof typeof icons
              ] ?? ShieldCheck;

            const isActive =
              isActiveNavigation(
                pathname,
                item.href,
              );

            if (!item.available) {
              return (
                <div
                  key={item.href}
                  aria-disabled="true"
                  className="flex items-center gap-3 rounded-lg px-3 py-3 text-xs text-muted-foreground"
                >

                  <Icon
                    className="size-4 shrink-0"
                    aria-hidden="true"
                  />

                  <span className="flex-1">
                    {item.label}
                  </span>

                  <span className="text-[10px]">
                    Soon
                  </span>

                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={
                  isActive ? "page" : undefined
                }
                onClick={() => {
                  setOpen(false);
                  onNavigate?.();
                }}
                className={`flex items-center gap-3 rounded-lg px-3 py-3 text-xs font-medium ${
                  isActive
                    ? "bg-secondary text-primary"
                    : "hover:bg-muted hover:text-primary"
                }`}
              >

                <Icon
                  className="size-4 shrink-0"
                  aria-hidden="true"
                />

                {item.label}

              </Link>
            );
          })}

        </div>
      )}

    </div>
  );
}