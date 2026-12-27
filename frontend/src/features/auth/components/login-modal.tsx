
"use client";

import {
  useEffect,
  useId,
  useRef,
} from "react";

import {
  LockKeyhole,
  X,
} from "lucide-react";

import {
  LoginForm,
} from "@/features/auth/components/login-form";

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
}

export function LoginModal({
  open,
  onClose,
}: LoginModalProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (!open) {
      if (dialog.open) {
        dialog.close();
      }

      return;
    }

    const root = document.documentElement;
    const body = document.body;

    const previousRootOverflow =
      root.style.overflow;

    const previousBodyOverflow =
      body.style.overflow;

    root.style.overflow = "hidden";
    body.style.overflow = "hidden";

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      root.style.overflow =
        previousRootOverflow;

      body.style.overflow =
        previousBodyOverflow;
    };
  }, [open]);

  function handleClose() {
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClose={handleClose}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-[440px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[24px] border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-slate-950/30 backdrop:backdrop-blur-md"
    >
      {open && (
        <section className="relative p-6 sm:p-8">

          <button
            type="button"
            aria-label="Close sign in"
            onClick={handleClose}
            className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>

          <div className="mb-6">

            <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-secondary text-primary">

              <LockKeyhole
                className="size-5"
                aria-hidden="true"
              />

            </div>

            <p className="section-eyebrow">
              Secure workspace
            </p>

            <h2
              id={titleId}
              className="mt-3 font-heading text-3xl font-semibold tracking-tight"
            >
              Welcome back.
            </h2>

            <p
              id={descriptionId}
              className="mt-2 text-sm text-muted-foreground"
            >
              Sign in to your intelligence workspace.
            </p>

          </div>

          <LoginForm />

          <p className="mt-5 border-t pt-4 text-center text-xs leading-5 text-muted-foreground">
            Access is restricted to authorized accounts.
            Contact your administrator for assistance.
          </p>

        </section>
      )}
    </dialog>
  );
}
