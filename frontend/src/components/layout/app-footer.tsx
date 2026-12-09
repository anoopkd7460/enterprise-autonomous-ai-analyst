"use client";

import {
  ArrowUpRight,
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
      { label: "Business questions" },
      { label: "Analytical insights" },
      { label: "Recommendations" },
    ],
  },
  {
    title: "Data & knowledge",
    items: [
      { label: "Dataset analytics" },
      { label: "Document intelligence" },
      { label: "Business evidence" },
      { label: "Information discovery" },
    ],
  },
  {
    title: "Workspace",
    items: [
      { label: "Executive overview" },
      { label: "Analyst workspace" },
      { label: "Data exploration" },
      { label: "Business reporting" },
    ],
  },
  {
    title: "Governance",
    items: [
      { label: "Secure access" },
      { label: "Account permissions" },
      { label: "Data ownership" },
      { label: "Data protection" },
    ],
  },
  {
    title: "Business value",
    items: [
      { label: "Decision support" },
      { label: "Operational insights" },
      { label: "Performance analysis" },
      { label: "Evidence-based reporting" },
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
          {String.fromCharCode(169)} {new Date().getFullYear()} Enterprise
          Autonomous AI Analyst
        </p>

        <SocialLinks />

      </div>

    </footer>
  );
}
