
"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ChevronDown,
  LogOut,
  ShieldCheck,
} from "lucide-react";

import {
  useAuth,
} from "@/hooks/use-auth";

export function UserMenu() {
  const { user, logout } = useAuth();

  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const containerRef = useRef<HTMLDivElement>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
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
      handleKeyDown,
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick,
      );

      document.removeEventListener(
        "keydown",
        handleKeyDown,
      );
    };
  }, [open]);

  async function handleLogout() {
    if (pending) {
      return;
    }

    setError("");
    setPending(true);

    try {
      await logout();
    } catch {
      setError(
        "Unable to sign out. Please try again.",
      );

      setPending(false);
    }
  }

  const initial =
    user.email.charAt(0).toUpperCase();

  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label="Account options"
        aria-expanded={open}
        aria-controls={open ? "account-options" : undefined}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-full border bg-card p-1.5 pr-3 transition-colors hover:bg-muted"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
          {initial}
        </span>

        <span className="hidden text-xs font-medium capitalize xl:inline">
          {user.role}
        </span>

        <ChevronDown className="size-3.5 text-muted-foreground" />
      </button>

      {open && (
        <div
          id="account-options"
          className="absolute right-0 top-full z-50 mt-3 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border bg-card p-4 shadow-lg"
        >
          <p className="text-xs text-muted-foreground">
            Signed in as
          </p>

          <p className="mt-1 break-all text-sm font-semibold">
            {user.email}
          </p>

          <div className="mt-3 flex items-center gap-2 rounded-lg bg-secondary p-2 text-xs capitalize text-secondary-foreground">
            <ShieldCheck className="size-4" />

            {user.role} account
          </div>

          <div className="my-4 border-t" />

          <button
            type="button"
            disabled={pending}
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-destructive hover:bg-muted disabled:opacity-50"
          >
            <LogOut className="size-4" />

            {pending ? "Signing out..." : "Sign out"}
          </button>

          {error && (
            <p
              role="alert"
              className="mt-3 text-xs text-destructive"
            >
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
