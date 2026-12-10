import type { AnalyticsResponse } from "@/types/analytics";

import {
  ChartContent,
} from "@/features/visualizations/components/business-chart";

import {
  toAnalyticsChartModel,
} from "@/lib/analytics-projection";

import {
  formatChartValue,
} from "@/features/visualizations/lib/chart-formatters";

interface AnalyticsResultsProps {
  result: AnalyticsResponse;
}

export function AnalyticsResults({
  result,
}: AnalyticsResultsProps) {
  const rowMetrics = [
    {
      label: "Total rows",
      value: result.total_rows,
    },
    {
      label: "Analyzed rows",
      value: result.analyzed_rows,
    },
    {
      label: "Excluded rows",
      value: result.excluded_rows,
    },
  ];

  const statistics = result.statistics;
  const correlation = result.correlation;

  const statisticalMetrics = statistics
    ? [
        ["Count", statistics.count],
        ["Mean", statistics.mean],
        ["Median", statistics.median],
        ["Minimum", statistics.minimum],
        ["Maximum", statistics.maximum],
        ["Sample standard deviation", statistics.standard_deviation],
      ] as const
    : [];

  return (
    <section
      aria-label="Analytics results"
      className="min-w-0 space-y-5"
    >
      <div className="editorial-card p-5">
        <p className="section-eyebrow">
          Analysis complete
        </p>

        <h2 className="mt-2 break-words font-heading text-xl font-semibold">
          {result.title}
        </h2>

        <p className="mt-1 break-words text-xs text-muted-foreground">
          {result.filename}
        </p>

        <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {rowMetrics.map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border bg-background p-4"
            >
              <dt className="text-xs text-muted-foreground">
                {metric.label}
              </dt>

              <dd className="mt-2 text-xl font-semibold tabular-nums">
                {formatChartValue(metric.value)}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {result.warnings.length > 0 && (
        <section
          aria-label="Analysis notes"
          className="rounded-xl border bg-secondary/40 p-4"
        >
          <h3 className="text-sm font-semibold">
            Analysis notes
          </h3>

          <ul className="mt-2 list-disc space-y-2 pl-5 text-xs leading-5 text-muted-foreground">
            {result.warnings.map((warning, index) => (
              <li key={index}>
                {warning}
              </li>
            ))}
          </ul>
        </section>
      )}

      {result.visualization && (
        <ChartContent
          chart={toAnalyticsChartModel(result.visualization)}
        />
      )}

      {statistics && (
        <section className="editorial-card p-5">
          <h3 className="font-heading text-lg font-semibold">
            Descriptive statistics
          </h3>

          <p className="mt-1 break-words text-xs text-muted-foreground">
            Metric: {statistics.column}
          </p>

          <div className="mt-4 overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <caption className="sr-only">
                Statistics for {statistics.column}
              </caption>

              <thead className="bg-muted text-left">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Statistic
                  </th>

                  <th scope="col" className="px-4 py-3 text-right">
                    Value
                  </th>
                </tr>
              </thead>

              <tbody>
                {statisticalMetrics.map(([label, value]) => (
                  <tr key={label} className="border-t">
                    <th scope="row" className="px-4 py-3 text-left font-medium">
                      {label}
                    </th>

                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatChartValue(value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {correlation && (
        <section className="editorial-card min-w-0 p-5">
          <h3 className="font-heading text-lg font-semibold">
            Correlation matrix
          </h3>

          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Pearson coefficients range from -1 to +1.
            Undefined correlations are displayed as N/A.
            Correlation does not imply causation.
          </p>

          <div className="mt-4 overflow-x-auto rounded-xl border">
            <table className="w-full text-xs">
              <caption className="sr-only">
                Pearson correlation coefficients
              </caption>

              <thead className="bg-muted">
                <tr>
                  <th scope="col" className="p-3 text-left">
                    Variable
                  </th>

                  {correlation.columns.map((column) => (
                    <th
                      key={column}
                      scope="col"
                      className="min-w-24 break-all p-3 text-center"
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {correlation.values.map((row, rowIndex) => (
                  <tr key={correlation.columns[rowIndex]} className="border-t">
                    <th
                      scope="row"
                      className="min-w-24 break-all bg-muted p-3 text-left font-medium"
                    >
                      {correlation.columns[rowIndex]}
                    </th>

                    {row.map((value, columnIndex) => (
                      <td
                        key={columnIndex}
                        title={value === null ? "Undefined" : String(value)}
                        className={[
                          "border-l p-3 text-center font-medium tabular-nums",
                          value === null
                            ? "bg-muted text-muted-foreground"
                            : value >= 0.7
                              ? "bg-teal-100 text-teal-900"
                              : value <= -0.7
                                ? "bg-rose-100 text-rose-900"
                                : "",
                        ].join(" ")}
                      >
                        {value === null
                          ? "N/A"
                          : value.toFixed(3)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            Values are displayed to three decimal places.
          </p>
        </section>
      )}
    </section>
  );
}
