"use client";

import {
  useMemo,
  useState,
} from "react";

import {
  ChartNoAxesCombined,
  Table2,
} from "lucide-react";

import {
  BusinessBarChart,
} from "@/features/visualizations/components/business-bar-chart";

import {
  BusinessLineChart,
} from "@/features/visualizations/components/business-line-chart";

import {
  ChartDataTable,
} from "@/features/visualizations/components/chart-data-table";

import {
  ChartFallback,
} from "@/features/visualizations/components/chart-fallback";

import {
  adaptPlotlyChart,
} from "@/features/visualizations/lib/plotly-chart-adapter";

import type { ChartModel } from "@/types/chart";

interface BusinessChartProps {
  figure: unknown;
}

interface ChartContentProps {
  chart: ChartModel;
}

type ChartView = "chart" | "table";

export function ChartContent({
  chart,
}: ChartContentProps) {
  const [view, setView] =
    useState<ChartView>("chart");

  const missingCount = chart.points.filter(
    (point) => point.value === null,
  ).length;

  const selectedClass =
    "bg-secondary text-primary font-semibold";

  const defaultClass =
    "text-muted-foreground hover:bg-muted";

  return (
    <section
      aria-label="Business visualization"
      className="min-w-0 rounded-2xl border bg-card"
    >
      <header className="space-y-4 border-b p-5">
        <div className="space-y-2">
          <p className="section-eyebrow">
            {chart.kind === "bar"
              ? "Business comparison"
              : "Trend analysis"}
          </p>

          <h3 className="break-words font-heading text-lg font-semibold">
            {chart.title}
          </h3>

          <p className="text-xs text-muted-foreground">
            {chart.points.length} observations
            {" · "}
            {chart.seriesName}
          </p>
        </div>

        <div
          role="group"
          aria-label="Visualization display mode"
          className="flex w-fit flex-wrap gap-1 rounded-xl border p-1"
        >
          <button
            type="button"
            aria-pressed={view === "chart"}
            onClick={() => setView("chart")}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
              view === "chart"
                ? selectedClass
                : defaultClass
            }`}
          >
            <ChartNoAxesCombined className="size-4" />
            Chart
          </button>

          <button
            type="button"
            aria-pressed={view === "table"}
            onClick={() => setView("table")}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
              view === "table"
                ? selectedClass
                : defaultClass
            }`}
          >
            <Table2 className="size-4" />
            Data table
          </button>
        </div>
      </header>

      <div className="min-w-0 p-4 sm:p-5">
        {view === "chart" ? (
          chart.kind === "bar" ? (
            <BusinessBarChart chart={chart} />
          ) : (
            <BusinessLineChart chart={chart} />
          )
        ) : (
          <ChartDataTable chart={chart} />
        )}
      </div>

      <footer className="space-y-2 border-t px-5 py-4">
        {chart.kind === "line" && (
          <p className="text-xs leading-5 text-muted-foreground">
            Observations are displayed in source order
            with equally spaced categories.
          </p>
        )}

        {missingCount > 0 && (
          <p className="text-xs leading-5 text-muted-foreground">
            {missingCount} missing numerical observations.
            Missing values are not treated as zero.
          </p>
        )}

        <p className="text-xs leading-5 text-muted-foreground">
          Use the data table to review exact values.
        </p>
      </footer>
    </section>
  );
}

export function BusinessChart({
  figure,
}: BusinessChartProps) {
  const result = useMemo(
    () => adaptPlotlyChart(figure),
    [figure],
  );

  if (result.status !== "ready") {
    return <ChartFallback result={result} />;
  }

  return <ChartContent chart={result.chart} />;
}
