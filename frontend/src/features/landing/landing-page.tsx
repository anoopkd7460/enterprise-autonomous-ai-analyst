
"use client";

import {
  useState,
} from "react";

import {
  ArrowUpRight,
  ChartNoAxesCombined,
  Database,
  FileSearch,
  Workflow,
} from "lucide-react";

import {
  BrandLogo,
} from "@/components/shared/brand-logo";

import {
  AppFooter,
} from "@/components/layout/app-footer";

import {
  LoginModal,
} from "@/features/auth/components/login-modal";

interface LandingPageProps {
  initialLoginOpen?: boolean;
}

const capabilities = [
  {
    title: "Business Intelligence",
    description:
      "Ask business questions and discover meaningful insights from authorized information.",
    icon: Database,
  },
  {
    title: "Document Intelligence",
    description:
      "Discover relevant information and supporting evidence from business documents.",
    icon: FileSearch,
  },
  {
    title: "Data Analytics",
    description:
      "Explore business datasets and understand important patterns and trends.",
    icon: Workflow,
  },
];

export function LandingPage({
  initialLoginOpen = false,
}: LandingPageProps) {
  const [loginOpen, setLoginOpen] =
    useState(initialLoginOpen);

  function openLogin() {
    window.scrollTo(0, 0);
    setLoginOpen(true);
  }

  function closeLogin() {
    setLoginOpen(false);

    const url = new URL(window.location.href);

    if (url.searchParams.has("login")) {
      url.searchParams.delete("login");

      window.history.replaceState(
        window.history.state,
        "",
        url.pathname + url.search + url.hash,
      );
    }
  }

  return (
    <div
      className={
        loginOpen
          ? "h-dvh overflow-hidden bg-background text-foreground"
          : "min-h-dvh bg-background text-foreground"
      }
    >

      <header className="border-b bg-background">

        <div className="workspace-container flex min-h-16 items-center justify-between gap-4 py-3">

          <BrandLogo />

          <nav
            aria-label="Public navigation"
            className="hidden items-center gap-8 md:flex"
          >
            <a
              href="#platform"
              className="text-sm text-muted-foreground hover:text-primary"
            >
              Platform
            </a>

            <a
              href="#technology"
              className="text-sm text-muted-foreground hover:text-primary"
            >
              Technology
            </a>

            <a
              href="#resources"
              className="text-sm text-muted-foreground hover:text-primary"
            >
              Resources
            </a>
          </nav>

          <button
            type="button"
            onClick={openLogin}
            className="shrink-0 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Sign in
          </button>

        </div>

      </header>

      <main className="workspace-container py-8 lg:py-12">

        <section
          id="platform"
          className="grid items-center gap-10 lg:grid-cols-2"
        >

          <div>

            <p className="section-eyebrow">
              Intelligence through data
            </p>

            <h1 className="mt-4 max-w-2xl font-heading text-5xl font-semibold leading-tight tracking-tight lg:text-6xl">

              See beyond the{" "}

              <span className="text-primary">
                numbers.
              </span>

            </h1>

            <p className="mt-5 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">
              A unified autonomous AI platform that
              transforms enterprise data, documents
              and complex business questions into
              meaningful analytical insights.
            </p>

            <button
              type="button"
              onClick={openLogin}
              className="mt-7 inline-flex items-center gap-3 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Launch workspace

              <ArrowUpRight className="size-4" />
            </button>

          </div>

          <div className="editorial-card relative hidden overflow-hidden p-6 lg:block">

            <svg
              viewBox="0 0 480 300"
              fill="none"
              aria-hidden="true"
              className="w-full"
            >
              {[55, 90, 125].map((radius) => (
                <circle
                  key={radius}
                  cx="240"
                  cy="150"
                  r={radius}
                  stroke="var(--analyst-periwinkle)"
                  strokeDasharray="4 7"
                />
              ))}

              {[
                { x: 240, y: 42 },
                { x: 108, y: 150 },
                { x: 372, y: 150 },
                { x: 240, y: 258 },
              ].map((node) => (
                <g key={`${node.x}-${node.y}`}>

                  <line
                    x1="240"
                    y1="150"
                    x2={node.x}
                    y2={node.y}
                    stroke="var(--analyst-periwinkle)"
                  />

                  <rect
                    x={node.x - 23}
                    y={node.y - 23}
                    width="46"
                    height="46"
                    rx="12"
                    fill="var(--analyst-lilac)"
                    stroke="var(--analyst-periwinkle)"
                  />

                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="6"
                    fill="var(--analyst-indigo)"
                  />

                </g>
              ))}

              <rect
                x="196"
                y="106"
                width="88"
                height="88"
                rx="25"
                fill="var(--analyst-indigo)"
              />

              <text
                x="240"
                y="160"
                textAnchor="middle"
                fontSize="26"
                fontWeight="700"
                fill="white"
              >
                AI
              </text>
            </svg>

            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">

              <ChartNoAxesCombined className="size-4 text-primary" />

              Multi-source analytical intelligence

            </div>

          </div>

        </section>

        <section
          id="technology"
          className="mt-10 grid gap-4 md:grid-cols-3"
        >

          {capabilities.map((item) => (
            <article
              key={item.title}
              className="editorial-card interactive-surface p-5"
            >

              <div className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">

                <item.icon
                  className="size-5"
                  aria-hidden="true"
                />

              </div>

              <h2 className="mt-4 font-heading text-base font-semibold">
                {item.title}
              </h2>

              <p className="mt-2 text-xs leading-6 text-muted-foreground">
                {item.description}
              </p>

            </article>
          ))}

        </section>

      </main>

      <div id="resources">
        <AppFooter variant="full" />
      </div>

      <LoginModal
        open={loginOpen}
        onClose={closeLogin}
      />

    </div>
  );
}
