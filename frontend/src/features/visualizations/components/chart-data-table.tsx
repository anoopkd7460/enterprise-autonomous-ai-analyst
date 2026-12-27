"use client";

import { useState } from "react";

import {
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import type { ChartModel } from "@/types/chart";

import {
  formatChartLabel,
  formatChartValue,
} from "@/features/visualizations/lib/chart-formatters";

const PAGE_SIZE = 20;

interface ChartDataTableProps {
  chart: ChartModel;
}

export function ChartDataTable({
  chart,
}: ChartDataTableProps) {
  const [page, setPage] = useState(0);

  const total = chart.points.length;

  const pageCount = Math.max(
    1,
    Math.ceil(total / PAGE_SIZE),
  );

  const currentPage = Math.min(
    page,
    pageCount - 1,
  );

  const start = currentPage * PAGE_SIZE;

  const end = Math.min(
    start + PAGE_SIZE,
    total,
  );

  const observations = chart.points.slice(
    start,
    end,
  );

  return (
    <section
      aria-label="Chart data table"
      className="min-w-0 space-y-4"
    >
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            Numerical observations for {chart.title}
          </caption>

          <thead className="bg-muted text-xs text-muted-foreground">
            <tr>
              <th
                scope="col"
                className="px-4 py-3 font-semibold"
              >
                {chart.xAxisLabel}
              </th>

              <th
                scope="col"
                className="px-4 py-3 text-right font-semibold"
              >
                {chart.yAxisLabel}
              </th>
            </tr>
          </thead>

          <tbody>
            {observations.map((point, index) => (
              <tr
                key={start + index}
                className="border-t hover:bg-muted/40"
              >
                <td className="max-w-64 break-words px-4 py-3">
                  {formatChartLabel(point.label)}
                </td>

                <td className="px-4 py-3 text-right font-medium tabular-nums">
                  {point.value === null ? (
                    <span className="text-muted-foreground">
                      Not available
                    </span>
                  ) : (
                    formatChartValue(point.value)
                  )}
                </td>
              </tr>
            ))}

            {total === 0 && (
              <tr>
                <td
                  colSpan={2}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  No observations available.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p
          aria-live="polite"
          className="text-xs text-muted-foreground"
        >
          Showing {total === 0 ? 0 : start + 1}
          {"–"}{end} of {total} observations
        </p>

        {pageCount > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous chart data page"
              disabled={currentPage === 0}
              onClick={() =>
                setPage(currentPage - 1)
              }
              className="rounded-lg border p-2 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-4" />
            </button>

            <span className="text-xs tabular-nums text-muted-foreground">
              {currentPage + 1} / {pageCount}
            </span>

            <button
              type="button"
              aria-label="Next chart data page"
              disabled={currentPage >= pageCount - 1}
              onClick={() =>
                setPage(currentPage + 1)
              }
              className="rounded-lg border p-2 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
