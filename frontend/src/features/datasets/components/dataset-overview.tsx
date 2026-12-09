
import {
  Columns3,
  Database,
  Fingerprint,
  Hash,
  ListChecks,
  Rows3,
} from "lucide-react";

import type {
  DatasetProfileResponse,
} from "@/types/dataset";

interface DatasetOverviewProps {
  profile: DatasetProfileResponse | null;
}

const numberFormatter =
  new Intl.NumberFormat("en-IN");

export function DatasetOverview({
  profile,
}: DatasetOverviewProps) {

  const summary = profile?.summary;

  const metrics = [
    {
      label: "Total rows",
      value: summary?.rows,
      icon: Rows3,
    },
    {
      label: "Columns",
      value: summary?.columns,
      icon: Columns3,
    },
    {
      label: "Numeric columns",
      value: summary?.numeric_columns,
      icon: Hash,
    },
    {
      label: "Missing values",
      value: summary?.missing_values,
      icon: Database,
    },
    {
      label: "Duplicate rows",
      value: summary?.duplicate_rows,
      icon: Fingerprint,
    },
    {
      label: "Data completeness",
      value: summary
        ? `${(
            100 - summary.missing_percentage
          ).toFixed(2)}%`
        : undefined,
      icon: ListChecks,
    },
  ];

  return (
    <section
      aria-label="Dataset overview"
      className="editorial-card min-w-0 p-5 sm:p-6"
    >

      <div>

        <p className="section-eyebrow">
          Dataset summary
        </p>

        <h2 className="mt-2 font-heading text-xl font-semibold">
          Dataset overview
        </h2>

        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          {profile
            ? "Calculated from your uploaded dataset."
            : "Upload a file to discover its structure and quality."}
        </p>

      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">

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

            <p className="mt-3 break-words font-heading text-2xl font-semibold tabular-nums">
              {typeof metric.value === "number"
                ? numberFormatter.format(
                    metric.value,
                  )
                : metric.value ?? "—"}
            </p>

          </article>

        ))}

      </div>

    </section>
  );
}
