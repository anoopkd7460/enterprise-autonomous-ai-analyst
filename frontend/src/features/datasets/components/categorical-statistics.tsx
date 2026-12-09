
import type {
  CategoricalColumnSummary,
} from "@/types/dataset";

interface CategoricalStatisticsProps {
  statistics: CategoricalColumnSummary[];
}

export function CategoricalStatistics({
  statistics,
}: CategoricalStatisticsProps) {

  return (
    <section className="min-w-0 space-y-4">

      <div>

        <h3 className="font-heading text-lg font-semibold">
          Categorical statistics
        </h3>

        <p className="mt-2 text-xs text-muted-foreground">
          Most frequent values within
          categorical and boolean columns.
        </p>

      </div>

      {statistics.length === 0 ? (

        <p className="rounded-xl border bg-background p-6 text-sm text-muted-foreground">
          No categorical or boolean columns
          were identified.
        </p>

      ) : (

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">

          {statistics.map((column) => (

            <article
              key={column.column}
              className="min-w-0 rounded-2xl border bg-background p-4"
            >

              <div className="flex items-start justify-between gap-3">

                <h4 className="min-w-0 break-words font-heading text-sm font-semibold">
                  {column.column}
                </h4>

                <span className="shrink-0 text-xs text-muted-foreground">
                  {column.unique_count.toLocaleString("en-IN")} unique
                </span>

              </div>

              <div className="mt-4 space-y-3">

                {column.top_values.length === 0 ? (

                  <p className="text-xs text-muted-foreground">
                    No non-missing values.
                  </p>

                ) : (

                  column.top_values.map(
                    (item, index) => (

                      <div
                        key={`${index}-${item.value}`}
                        className="space-y-2"
                      >

                        <div className="flex items-start justify-between gap-3 text-xs">

                          <span
                            title={item.value}
                            className="min-w-0 flex-1 break-words"
                          >
                            {item.value || "(Empty string)"}
                          </span>

                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {item.count.toLocaleString("en-IN")}
                            {" · "}
                            {item.percentage.toFixed(1)}%
                          </span>

                        </div>

                        <div
                          role="progressbar"
                          aria-label={`${column.column}: ${item.value}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={item.percentage}
                          className="h-2 overflow-hidden rounded-full bg-muted"
                        >

                          <div
                            className="h-full rounded-full bg-primary"
                            style={{
                              width: `${item.percentage}%`,
                            }}
                          />

                        </div>

                      </div>

                    ),
                  )

                )}

              </div>

            </article>

          ))}

        </div>

      )}

      <p className="text-xs text-muted-foreground">
        Up to five frequent values per column.
        Percentages are calculated using
        non-missing observations.
      </p>

    </section>
  );
}
