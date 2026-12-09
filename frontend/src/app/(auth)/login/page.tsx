import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import {
  Database,
  FileSearch,
  LockKeyhole,
  Workflow,
} from "lucide-react";

import {
  BrandLogo,
} from "@/components/shared/brand-logo";

import {
  AppFooter,
} from "@/components/layout/app-footer";

import {
  LoginForm,
} from "@/features/auth/components/login-form";

import {
  getOptionalUser,
} from "@/lib/server/current-user";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to your enterprise intelligence workspace.",
};

async function LoginAccess() {
  const user = await getOptionalUser();

  if (user) {
    redirect("/dashboard");
  }

  return <LoginForm />;
}

const capabilities = [
  {
    icon: Database,
    label: "Structured data intelligence",
  },
  {
    icon: FileSearch,
    label: "Evidence-based document retrieval",
  },
  {
    icon: Workflow,
    label: "Autonomous multi-agent analysis",
  },
];

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">

      <header className="workspace-container py-3">
        <BrandLogo href="/login" />
      </header>

      <main className="workspace-container grid flex-1 items-center gap-8 py-4 lg:grid-cols-2 lg:py-5">

        <section className="relative hidden lg:block">

          <p className="section-eyebrow">
            Intelligence through data
          </p>

          <h1 className="mt-4 max-w-xl font-heading text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            Every question begins with possibility.
          </h1>

          <p className="mt-3 max-w-lg text-sm leading-6 text-muted-foreground">
            Discover meaningful business insights
            through a unified workspace for enterprise
            data, documents and autonomous analytics.
          </p>

          <svg
            viewBox="0 0 360 180"
            aria-hidden="true"
            className="my-3 h-24 w-full max-w-lg text-primary"
            fill="none"
          >
            {[0, 1, 2, 3, 4, 5, 6].map((index) => (
              <ellipse
                key={index}
                cx="180"
                cy="90"
                rx={25 + index * 10}
                ry={45 + index * 4}
                transform={`rotate(${index * 26} 180 90)`}
                stroke="currentColor"
                strokeWidth="0.8"
                opacity="0.45"
              />
            ))}

            <circle
              cx="180"
              cy="90"
              r="8"
              fill="currentColor"
            />
          </svg>

          <div className="space-y-2">

            {capabilities.map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-3"
              >
                <div className="flex size-9 items-center justify-center rounded-lg bg-secondary text-primary">

                  <item.icon
                    className="size-4"
                    aria-hidden="true"
                  />

                </div>

                <span className="text-sm font-medium">
                  {item.label}
                </span>
              </div>
            ))}

          </div>

        </section>

        <section className="editorial-card mx-auto w-full max-w-md p-6 sm:p-7">

          <div className="mb-5">

            <div className="mb-3 flex size-10 items-center justify-center rounded-2xl bg-secondary text-primary">

              <LockKeyhole className="size-6" />

            </div>

            <p className="section-eyebrow">
              Secure workspace
            </p>

            <h2 className="mt-4 font-heading text-3xl font-semibold tracking-tight">
              Welcome back.
            </h2>

            <p className="mt-3 text-sm text-muted-foreground">
              Sign in to your analytics workspace.
            </p>

          </div>

          <Suspense
            fallback={
              <p role="status">
                Checking session...
              </p>
            }
          >
            <LoginAccess />
          </Suspense>

          <p className="mt-4 border-t pt-3 text-center text-xs leading-6 text-muted-foreground">
            Access is restricted to authorized accounts.
            Contact your administrator for assistance.
          </p>

        </section>

      </main>

      <AppFooter variant="compact" />

    </div>
  );
}
