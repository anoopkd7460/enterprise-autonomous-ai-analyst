
import {
  FileText,
  UserRound,
  Users,
  AlertCircle,
} from "lucide-react";

import type {
  DocumentListResponse,
} from "@/types/document";

interface DocumentOverviewProps {
  page: DocumentListResponse | null;
}

export function DocumentOverview({
  page,
}: DocumentOverviewProps) {
  const documents = page?.documents;

  const metrics = [
    {
      label: "Documents on page",
      value: documents?.length,
      icon: FileText,
    },
    {
      label: "Owned by you",
      value: documents?.filter(
        (item) => item.access === "owner",
      ).length,
      icon: UserRound,
    },
    {
      label: "Shared with you",
      value: documents?.filter(
        (item) => item.access === "granted",
      ).length,
      icon: Users,
    },
    {
      label: "Unavailable",
      value: documents?.filter(
        (item) => item.status === "unavailable",
      ).length,
      icon: AlertCircle,
    },
  ];

  return (
    <section
      aria-label="Document overview"
      className="editorial-card min-w-0 p-5 sm:p-6"
    >
      <p className="section-eyebrow">
        Knowledge overview
      </p>

      <h2 className="mt-2 font-heading text-xl font-semibold">
        Your document library
      </h2>

      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        Understand the documents available within your
        authorized workspace.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {metrics.map((metric) => (
          <article
            key={metric.label}
            className="min-w-0 rounded-xl border bg-background p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {metric.label}
              </p>

              <metric.icon
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
            </div>

            <p className="mt-3 font-heading text-2xl font-semibold tabular-nums">
              {metric.value ?? "—"}
            </p>
          </article>
        ))}
      </div>

      <p className="mt-4 text-xs leading-5 text-muted-foreground">
        Counts represent documents on the current page,
        not the complete document library.
      </p>
    </section>
  );
}
