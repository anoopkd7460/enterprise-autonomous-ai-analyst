
import Link from "next/link";

import {
  ArrowUpRight,
  ChartNoAxesCombined,
  Database,
  FileSearch,
  LockKeyhole,
  ShieldCheck,
  Workflow,
} from "lucide-react";

import {
  MetricCard,
} from "@/components/shared/metric-card";

import {
  StatusIndicator,
} from "@/components/shared/status-indicator";

import {
  getNavigationItems,
} from "@/lib/navigation";

import {
  hasPermission,
} from "@/lib/permissions";

import type {
  BackendHealth,
} from "@/lib/server/health-service";

import type {
  AuthenticatedUser,
  Permission,
} from "@/types/auth";

interface DashboardOverviewProps {
  user: AuthenticatedUser;
  health: BackendHealth;
}

const permissions: readonly Permission[] = [
  "view_results",
  "run_analysis",
  "manage_users",
  "manage_resources",
];

const capabilities = [
  {
    title: "AI Analyst",
    href: "/analysis",
    description:
      "Ask business questions and discover actionable insights.",
    icon: Workflow,
  },
  {
    title: "Datasets",
    href: "/datasets",
    description:
      "Explore structured data and generate analytical summaries.",
    icon: Database,
  },
  {
    title: "Documents",
    href: "/documents",
    description:
      "Discover relevant evidence from authorized business documents.",
    icon: FileSearch,
  },
  {
    title: "Analytics",
    href: "/analytics",
    description:
      "Explore analytical results and interactive visualizations.",
    icon: ChartNoAxesCombined,
  },
  {
    title: "User management",
    href: "/users",
    description:
      "Manage authorized user accounts and application roles.",
    icon: ShieldCheck,
  },
  {
    title: "Resource management",
    href: "/resources",
    description:
      "Control resource ownership and explicit access grants.",
    icon: LockKeyhole,
  },
];

export function DashboardOverview({
  user,
  health,
}: DashboardOverviewProps) {
  const navigation = getNavigationItems(user.role);

  const permissionCount = permissions.filter(
    (permission) =>
      hasPermission(user.role, permission),
  ).length;

  const visibleCapabilities = capabilities.filter(
    (capability) =>
      navigation.some(
        (item) => item.href === capability.href,
      ),
  );

  const canAnalyze = hasPermission(
    user.role,
    "run_analysis",
  );

  const analysisAvailable = navigation.some(
    (item) =>
      item.href === "/analysis" && item.available,
  );

  const healthTone =
    health === "healthy"
      ? "success"
      : health === "degraded"
        ? "warning"
        : "danger";

  return (
    <main className="workspace-container space-y-4 py-4 lg:space-y-5 lg:py-5">

      <section className="relative flex min-h-24 items-center justify-between overflow-hidden">

        <div className="relative z-10 max-w-3xl">

          <p className="section-eyebrow">
            Enterprise intelligence / Overview
          </p>

          <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            See beyond the numbers.
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            A unified workspace for understanding
            business data, discovering evidence and
            making informed decisions.
          </p>

          <div className="mt-2">
            <StatusIndicator status={health} />
          </div>

        </div>

        <svg
          viewBox="0 0 200 200"
          aria-hidden="true"
          className="hidden size-28 shrink-0 text-primary opacity-50 md:block"
          fill="none"
        >
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <ellipse
              key={index}
              cx="100"
              cy="100"
              rx={24 + index * 10}
              ry={54 + index * 4}
              transform={`rotate(${index * 30} 100 100)`}
              stroke="currentColor"
              strokeWidth="0.8"
            />
          ))}

          <circle
            cx="100"
            cy="100"
            r="8"
            fill="currentColor"
          />
        </svg>

      </section>

      <section
        aria-label="Account and system overview"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <MetricCard
          label="Account role"
          value={user.role}
          description="Authenticated account role"
          icon={ShieldCheck}
        />

        <MetricCard
          label="Session"
          value="Active"
          description="Verified authenticated session"
          icon={LockKeyhole}
          tone="success"
        />

        <MetricCard
          label="Role permissions"
          value={`${permissionCount} / ${permissions.length}`}
          description="Permissions assigned to your role"
          icon={Database}
        />

        <MetricCard
          label="Service availability"
          value={health}
          description="Current platform service status"
          icon={ChartNoAxesCombined}
          tone={healthTone}
        />
      </section>

      {canAnalyze ? (

        <section className="intelligence-surface relative overflow-hidden p-5 sm:p-6">

          <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full border border-white/10" />

          <div className="pointer-events-none absolute -right-12 -top-12 size-64 rounded-full border border-white/10" />

          <div className="relative max-w-3xl">

            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-200">
              Autonomous analysis
            </p>

            <h2 className="mt-2 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
              Turn questions into intelligence.
            </h2>

            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">
              Explore authorized business data,
              discover document evidence and
              understand important business trends
              within a single intelligent workspace.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">

              {[
                "Business queries",
                "Document insights",
                "Data analytics",
              ].map((label) => (
                <span
                  key={label}
                  className="rounded-full border border-white/15 px-3 py-1 text-xs text-indigo-200"
                >
                  {label}
                </span>
              ))}

            </div>

            {analysisAvailable ? (
              <Link
                href="/analysis"
                className="mt-8 inline-flex items-center gap-2 rounded-full bg-indigo-100 px-6 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-white"
              >
                Open AI Analyst Studio

                <ArrowUpRight className="size-4" />
              </Link>
            ) : (
              <p className="mt-3 text-xs text-indigo-200">
                AI Analyst Studio is coming soon.
              </p>
            )}

          </div>
        </section>

      ) : (

        <section className="editorial-card p-8">

          <p className="section-eyebrow">
            Authorized workspace
          </p>

          <h2 className="mt-4 font-heading text-2xl font-semibold">
            Business intelligence viewer
          </h2>

          <p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">
            Your account has read-only access to
            authorized analytical results.
            Analysis execution and administration
            require additional role permissions.
          </p>

        </section>

      )}

      <section aria-labelledby="capabilities-heading">

        <div className="mb-3">

          <p className="section-eyebrow">
            Workspace modules
          </p>

          <h2
            id="capabilities-heading"
            className="mt-1 font-heading text-xl font-semibold tracking-tight"
          >
            Intelligence capabilities
          </h2>

          <p className="mt-2 text-sm text-muted-foreground">
            Modules associated with your account role.
          </p>

        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">

          {visibleCapabilities.map((capability) => {
            const available = navigation.some(
              (item) =>
                item.href === capability.href &&
                item.available,
            );

            return (
              <article
                key={capability.href}
                className="editorial-card interactive-surface flex flex-col p-4"
              >

                <div className="flex items-center justify-between">

                  <div className="flex size-8 items-center justify-center rounded-xl bg-secondary text-primary">

                    <capability.icon
                      className="size-5"
                      aria-hidden="true"
                    />

                  </div>

                  <span className="text-[11px] text-muted-foreground">
                    {available
                      ? "Available"
                      : "Coming soon"}
                  </span>

                </div>

                <h3 className="mt-3 font-heading text-sm font-semibold">
                  {capability.title}
                </h3>

                <p className="mt-2 flex-1 text-xs leading-5 text-muted-foreground">
                  {capability.description}
                </p>

                {available && (
                  <Link
                    href={capability.href}
                    className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
                  >
                    Open workspace

                    <ArrowUpRight className="size-4" />
                  </Link>
                )}

              </article>
            );
          })}

        </div>

      </section>

    </main>
  );
}
