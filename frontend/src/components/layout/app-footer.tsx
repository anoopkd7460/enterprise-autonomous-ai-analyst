
import { ArrowUpRight } from "lucide-react";

import {
  GitHubIcon,
  LinkedInIcon,
} from "@/components/shared/social-icons";

import {
  BrandLogo,
} from "@/components/shared/brand-logo";

const REPOSITORY =
  "https://github.com/anoopkd7460/enterprise-autonomous-ai-analyst";

const GITHUB_PROFILE =
  "https://github.com/anoopkd7460";

const LINKEDIN_PROFILE =
  "https://www.linkedin.com/in/anoop-dwivedi/";

const footerGroups = [
  {
    title: "Platform",
    items: [
      "Business intelligence",
      "AI-powered analysis",
      "Document intelligence",
      "Dataset analytics",
    ],
  },
  {
    title: "Technology",
    items: [
      "Text-to-SQL",
      "Hybrid RAG",
      "Multi-agent orchestration",
      "Semantic retrieval",
    ],
  },
  {
    title: "Governance",
    items: [
      "Secure authentication",
      "Role-based access",
      "Resource authorization",
      "Controlled data access",
    ],
  },
  {
    title: "Engineering",
    items: [
      "Python",
      "FastAPI",
      "LangChain & LangGraph",
      "Next.js & PostgreSQL",
    ],
  },
];

interface AppFooterProps {
  variant?: "full" | "compact";
}

export function AppFooter({
  variant = "compact",
}: AppFooterProps) {
  return (
    <footer className="shrink-0 border-t bg-background">
      <div className="workspace-container">

        {variant === "full" && (
          <div className="grid gap-12 py-16 lg:grid-cols-[1fr_2fr]">

            <div className="max-w-sm">
              <BrandLogo />

              <p className="mt-6 text-sm leading-7 text-muted-foreground">
                An autonomous AI analytics platform
                designed to transform enterprise data
                into actionable business intelligence.
              </p>

              <p className="mt-12 text-xs leading-6 text-muted-foreground">
                Designed and developed by
                <br />
                Anoop Kumar Dwivedi.
                <br />
                Made in India.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-3">

              {footerGroups.map((group) => (
                <section key={group.title}>
                  <h2 className="mb-5 text-xs font-medium text-muted-foreground">
                    {group.title}
                  </h2>

                  <ul className="space-y-3">
                    {group.items.map((item) => (
                      <li
                        key={item}
                        className="text-sm"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}

              <section>
                <h2 className="mb-5 text-xs font-medium text-muted-foreground">
                  Resources
                </h2>

                <a
                  href={REPOSITORY}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm hover:text-primary"
                >
                  Project repository

                  <ArrowUpRight className="size-3" />
                </a>
              </section>

              <section>
                <h2 className="mb-5 text-xs font-medium text-muted-foreground">
                  Developer
                </h2>

                <div className="flex flex-col gap-3">
                  <a
                    href={GITHUB_PROFILE}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm hover:text-primary"
                  >
                    GitHub
                  </a>

                  <a
                    href={LINKEDIN_PROFILE}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm hover:text-primary"
                  >
                    LinkedIn
                  </a>
                </div>
              </section>
            </div>
          </div>
        )}

        <div className="flex flex-col items-center justify-between gap-3 py-3 sm:flex-row">

          <p className="text-center text-xs text-muted-foreground sm:text-left">
            © {new Date().getFullYear()} Enterprise
            Autonomous AI Analyst
          </p>

          <div className="flex items-center gap-5">
            <a
              href={REPOSITORY}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-muted-foreground hover:text-primary"
            >
              Project repository
            </a>

            <a
              href={GITHUB_PROFILE}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Developer GitHub profile"
              className="text-muted-foreground hover:text-primary"
            >
              <GitHubIcon className="size-4" />
            </a>

            <a
              href={LINKEDIN_PROFILE}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Developer LinkedIn profile"
              className="text-muted-foreground hover:text-primary"
            >
              <LinkedInIcon className="size-4" />
            </a>
          </div>
        </div>

        {variant === "full" && (
          <div className="mx-auto mb-8 flex max-w-2xl flex-col items-stretch justify-center gap-4 rounded-3xl bg-[var(--analyst-graphite)] px-6 py-5 text-white sm:flex-row sm:items-center sm:rounded-full">

            <a
              href={REPOSITORY}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 items-center justify-center gap-3"
            >
              <GitHubIcon className="size-5 text-indigo-200" />

              <span>
                <span className="block text-[10px] tracking-widest text-indigo-200">
                  EXPLORE PROJECT
                </span>

                <span className="text-sm font-medium">
                  GitHub Repository
                </span>
              </span>
            </a>

            <div className="hidden h-8 w-px bg-white/20 sm:block" />

            <a
              href={LINKEDIN_PROFILE}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 items-center justify-center gap-3"
            >
              <LinkedInIcon className="size-5 text-indigo-200" />

              <span>
                <span className="block text-[10px] tracking-widest text-indigo-200">
                  CONNECT WITH ME
                </span>

                <span className="text-sm font-medium">
                  LinkedIn Profile
                </span>
              </span>
            </a>

          </div>
        )}
      </div>
    </footer>
  );
}
