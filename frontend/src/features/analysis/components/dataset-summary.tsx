import {
  FileSpreadsheet,
} from "lucide-react";

import type {
  DatasetMetadata,
} from "@/types/analysis";

interface DatasetSummaryProps {
  metadata: DatasetMetadata;
}

function formatCount(
  value: number | null,
): string {
  return value === null
    ? "Unavailable"
    : value.toLocaleString("en-IN");
}

export function DatasetSummary({
  metadata,
}: DatasetSummaryProps) {
  const metrics = [
    {
      label: "Rows",
      value: metadata.rows,
    },
    {
      label: "Columns",
      value: metadata.columns,
    },
    {
      label: "Numeric columns",
      value: metadata.numeric_columns,
    },
    {
      label: "Missing values",
      value: metadata.missing_values,
    },
  ];

  return (
    <section className="rounded-xl border bg-background p-4">

      <div className="flex min-w-0 items-center gap-3">

        <FileSpreadsheet
          className="size-5 shrink-0 text-primary"
          aria-hidden="true"
        />

        <div className="min-w-0">

          <h3 className="text-sm font-semibold">
            Dataset overview
          </h3>

          {metadata.filename && (
            <p className="mt-1 break-all text-xs text-muted-foreground">
              {metadata.filename}
            </p>
          )}

        </div>

      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">

        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="rounded-lg border bg-card p-3"
          >

            <dt className="text-[11px] text-muted-foreground">
              {metric.label}
            </dt>

            <dd className="mt-2 font-heading text-lg font-semibold tabular-nums">
              {formatCount(metric.value)}
            </dd>

          </div>
        ))}

      </dl>

    </section>
  );
}