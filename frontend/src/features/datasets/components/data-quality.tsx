
import {
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";

import type {
  DatasetProfileResponse,
} from "@/types/dataset";

interface DataQualityProps {
  profile: DatasetProfileResponse;
}

export function DataQuality({
  profile,
}: DataQualityProps) {

  const summary = profile.summary;

  const missingColumns =
    profile.column_profiles
      .filter(
        (column) =>
          column.missing_count > 0,
      )
      .sort(
        (left, right) =>
          right.missing_count -
          left.missing_count,
      );

  const emptyColumns =
    profile.column_profiles.filter(
      (column) =>
        column.non_null_count === 0,
    );

  const hasQualityIssues =
    summary.missing_values > 0 ||
    summary.duplicate_rows > 0 ||
    emptyColumns.length > 0;

  return (
    <section className="min-w-0 space-y-5">

      <div>

        <h3 className="font-heading text-lg font-semibold">
          Data quality
        </h3>

        <p className="mt-2 text-xs text-muted-foreground">
          Review completeness, duplicate
          records and empty columns.
        </p>

      </div>

      <div className="grid gap-3 sm:grid-cols-3">

        {[
          {
            label: "Missing cells",
            value: summary.missing_values,
          },
          {
            label: "Duplicate records",
            value: summary.duplicate_rows,
          },
          {
            label: "Empty columns",
            value: summary.completely_empty_columns,
          },
        ].map((item) => (

          <article
            key={item.label}
            className="rounded-xl border bg-background p-4"
          >

            <div className="flex items-center justify-between">

              <p className="text-xs text-muted-foreground">
                {item.label}
              </p>

              {item.value > 0 ? (

                <AlertTriangle
                  aria-hidden="true"
                  className="size-4 text-amber-600"
                />

              ) : (

                <CheckCircle2
                  aria-hidden="true"
                  className="size-4 text-emerald-600"
                />

              )}

            </div>

            <p className="mt-3 font-heading text-2xl font-semibold tabular-nums">
              {item.value.toLocaleString("en-IN")}
            </p>

          </article>

        ))}

      </div>

      {!hasQualityIssues && (

        <div className="flex items-start gap-3 rounded-xl border bg-background p-4">

          <CheckCircle2
            aria-hidden="true"
            className="size-5 shrink-0 text-emerald-600"
          />

          <p className="text-sm leading-6">
            No missing cells, duplicate records
            or completely empty columns were
            detected.
          </p>

        </div>

      )}

      {missingColumns.length > 0 && (

        <div className="rounded-xl border p-4">

          <h4 className="font-heading text-sm font-semibold">
            Columns with missing values
          </h4>

          <div className="mt-4 space-y-4">

            {missingColumns.map((column) => (

              <div
                key={column.name}
                className="space-y-2"
              >

                <div className="flex items-center justify-between gap-3 text-xs">

                  <span className="min-w-0 break-words font-medium">
                    {column.name}
                  </span>

                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {column.missing_count.toLocaleString("en-IN")}
                    {" · "}
                    {column.missing_percentage.toFixed(2)}%
                  </span>

                </div>

                <div
                  role="progressbar"
                  aria-label={`${column.name} missing percentage`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={column.missing_percentage}
                  className="h-2 overflow-hidden rounded-full bg-muted"
                >

                  <div
                    className="h-full rounded-full bg-amber-500"
                    style={{
                      width: `${column.missing_percentage}%`,
                    }}
                  />

                </div>

              </div>

            ))}

          </div>

        </div>

      )}

      {emptyColumns.length > 0 && (

        <div className="rounded-xl border bg-background p-4">

          <h4 className="text-sm font-semibold">
            Completely empty columns
          </h4>

          <ul className="mt-3 list-disc space-y-1 pl-5 text-xs">

            {emptyColumns.map((column) => (

              <li
                key={column.name}
                className="break-words"
              >
                {column.name}
              </li>

            ))}

          </ul>

        </div>

      )}

      {profile.warnings.length > 0 && (

        <div className="rounded-xl border p-4">

          <h4 className="font-heading text-sm font-semibold">
            Profiling observations
          </h4>

          <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-5 text-muted-foreground">

            {profile.warnings.map(
              (warning, index) => (

                <li key={index}>
                  {warning}
                </li>

              ),
            )}

          </ul>

        </div>

      )}

      <p className="text-xs leading-5 text-muted-foreground">
        These checks describe the uploaded data.
        They do not automatically clean, impute
        or modify the original dataset.
      </p>

    </section>
  );
}
