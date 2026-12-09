"use client";

import {
  useId,
  useRef,
} from "react";

import {
  ArrowUpRight,
  ChevronUp,
  X,
} from "lucide-react";

import {
  BrandLogo,
} from "@/components/shared/brand-logo";

import {
  GitHubIcon,
  LinkedInIcon,
} from "@/components/shared/social-icons";

const REPOSITORY =
  "https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst";

const GITHUB_PROFILE =
  "https://github.com/anoopkd7460";

const LINKEDIN_PROFILE =
  "https://www.linkedin.com/in/anoop-dwivedi/";

interface FooterItem {
  label: string;
  href?: string;
}

interface FooterGroup {
  title: string;
  items: readonly FooterItem[];
}

const footerGroups: readonly FooterGroup[] = [
  {
    title: "Intelligence",
    items: [
      { label: "AI Analyst" },
      { label: "Text-to-SQL" },
      { label: "Agentic workflows" },
      { label: "Business insights" },
    ],
  },
  {
    title: "Data & knowledge",
    items: [
      { label: "Dataset analytics" },
      { label: "Document intelligence" },
      { label: "Hybrid RAG" },
      { label: "Semantic search" },
    ],
  },
  {
    title: "Infrastructure",
    items: [
      { label: "FastAPI" },
      { label: "PostgreSQL" },
      { label: "ChromaDB" },
      { label: "Redis" },
    ],
  },
  {
    title: "Governance",
    items: [
      { label: "JWT authentication" },
      { label: "Role-based access" },
      { label: "Resource ownership" },
      { label: "Data authorization" },
    ],
  },
  {
    title: "Engineering",
    items: [
      { label: "Python" },
      { label: "LangChain" },
      { label: "LangGraph" },
      { label: "Next.js" },
    ],
  },
  {
    title: "Project",
    items: [
      {
        label: "Source code",
        href: REPOSITORY,
      },
      {
        label: "Developer profile",
        href: GITHUB_PROFILE,
      },
      {
        label: "LinkedIn",
        href: LINKEDIN_PROFILE,
      },
    ],
  },
];

function SocialLinks() {
  return (
    <div className="flex items-center gap-5">

      <a
        href={GITHUB_PROFILE}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Developer GitHub profile"
        className="text-muted-foreground transition-colors hover:text-primary"
      >
        <GitHubIcon className="size-5" />
      </a>

      <a
        href={LINKEDIN_PROFILE}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Developer LinkedIn profile"
        className="text-muted-foreground transition-colors hover:text-primary"
      >
        <LinkedInIcon className="size-5" />
      </a>

    </div>
  );
}

function ProjectContactBar() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-stretch justify-center gap-4 rounded-3xl bg-[var(--analyst-graphite)] px-6 py-5 text-white shadow-lg sm:flex-row sm:items-center sm:rounded-full">

      <a
        href={REPOSITORY}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex flex-1 items-center justify-center gap-3"
      >
        <GitHubIcon className="size-5 shrink-0 text-indigo-200" />

        <span>
          <span className="block font-mono text-[10px] uppercase tracking-widest text-indigo-200">
            Explore project
          </span>

          <span className="mt-1 block text-xs font-semibold sm:text-sm">
            GitHub Repository
          </span>
        </span>

        <ArrowUpRight className="size-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
      </a>

      <div className="hidden h-9 w-px shrink-0 bg-white/20 sm:block" />

      <a
        href={LINKEDIN_PROFILE}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex flex-1 items-center justify-center gap-3"
      >
        <LinkedInIcon className="size-5 shrink-0 text-indigo-200" />

        <span>
          <span className="block font-mono text-[10px] uppercase tracking-widest text-indigo-200">
            Connect with me
          </span>

          <span className="mt-1 block text-xs font-semibold sm:text-sm">
            LinkedIn Profile
          </span>
        </span>

        <ArrowUpRight className="size-3 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
      </a>

    </div>
  );
}

function EditorialFooterContent() {
  return (
    <div className="workspace-container py-8 lg:py-12">

      <div className="grid gap-10 lg:grid-cols-[1.15fr_2fr] lg:gap-16">

        <div className="flex flex-col justify-between gap-10">

          <div>
            <BrandLogo />

            <p className="mt-6 max-w-xs text-sm leading-7 text-muted-foreground">
              An autonomous AI analytics platform
              designed to transform enterprise data,
              documents and complex business questions
              into actionable intelligence.
            </p>
          </div>

          <div>
            <p className="text-xs leading-6 text-muted-foreground">
              © {new Date().getFullYear()} Enterprise
              Autonomous AI Analyst.
            </p>

            <p className="text-xs leading-6 text-muted-foreground">
              Designed and developed by
              Anoop Kumar Dwivedi.
            </p>

            <p className="text-xs leading-6 text-muted-foreground">
              Made with{" "}
              <span
                aria-label="love"
                className="text-red-500"
              >
                &#9829;
              </span>{" "}
              in India.
            </p>

            <div className="mt-5">
              <SocialLinks />
            </div>
          </div>

        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-3 lg:gap-x-8 lg:gap-y-12">

          {footerGroups.map((group) => (
            <section key={group.title}>

              <h2 className="mb-4 text-xs font-medium text-muted-foreground">
                {group.title}
              </h2>

              <ul className="space-y-3">

                {group.items.map((item) => (
                  <li
                    key={item.label}
                    className="text-xs leading-5 sm:text-sm"
                  >
                    {item.href ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="transition-colors hover:text-primary hover:underline"
                      >
                        {item.label}
                      </a>
                    ) : (
                      <span>{item.label}</span>
                    )}
                  </li>
                ))}

              </ul>

            </section>
          ))}

        </div>

      </div>

      <div className="mt-10 lg:mt-14">
        <ProjectContactBar />
      </div>

    </div>
  );
}

interface AppFooterProps {
  variant?: "full" | "compact";
}

export function AppFooter({
  variant = "compact",
}: AppFooterProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const triggerRef =
    useRef<HTMLButtonElement>(null);

  const dialogId = useId();
  const headingId = useId();

  function openFooter() {
    dialogRef.current?.showModal();
  }

  function closeFooter() {
    dialogRef.current?.close();
  }

  if (variant === "full") {
    return (
      <footer className="shrink-0 border-t bg-[#f0efe9] text-[#20212b]">
        <EditorialFooterContent />
      </footer>
    );
  }

  return (
    <footer className="shrink-0 border-t bg-background">

      <div className="workspace-container flex flex-col items-center justify-between gap-2 py-3 sm:flex-row">

        <p className="text-center text-xs text-muted-foreground sm:text-left">
          © {new Date().getFullYear()} Enterprise
          Autonomous AI Analyst
        </p>

        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-controls={dialogId}
          onClick={openFooter}
          className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-primary"
        >
          Platform & resources

          <ChevronUp className="size-3.5" />
        </button>

        <SocialLinks />

      </div>

      <dialog
        ref={dialogRef}
        id={dialogId}
        aria-labelledby={headingId}
        onClose={() => triggerRef.current?.focus()}
        className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-[#e5e3dd] bg-[#f0efe9] p-0 text-[#20212b] shadow-2xl backdrop:bg-black/25"
      >

        <div className="workspace-container flex items-center justify-between border-b py-3">

          <h2
            id={headingId}
            className="section-eyebrow"
          >
            Platform & resources
          </h2>

          <button
            type="button"
            aria-label="Close platform resources"
            onClick={closeFooter}
            className="flex size-9 items-center justify-center rounded-full border bg-white transition-colors hover:bg-secondary"
          >
            <X className="size-4" />
          </button>

        </div>

        <EditorialFooterContent />

      </dialog>

    </footer>
  );
}
