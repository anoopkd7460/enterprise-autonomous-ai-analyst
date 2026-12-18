"use client";

import {
  formatChartLabel,
  formatChartValue,
} from "@/features/visualizations/lib/chart-formatters";

interface ChartTooltipProps {
  active?: boolean;
  label?: unknown;
  payload?: ReadonlyArray<{
    value?: unknown;
    name?: unknown;
  }>;
}

export function ChartTooltip({
  active,
  label,
  payload,
}: ChartTooltipProps) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="max-w-72 rounded-xl border bg-card p-4 text-card-foreground shadow-lg">
      <p className="mb-3 break-words text-xs font-semibold text-muted-foreground">
        {formatChartLabel(label)}
      </p>

      <div className="space-y-2">
        {payload.map((item, index) => (
          <div
            key={index}
            className="flex items-start justify-between gap-5"
          >
            <span className="break-words text-xs text-muted-foreground">
              {formatChartLabel(item.name)}
            </span>

            <span className="text-right text-sm font-semibold tabular-nums">
              {formatChartValue(item.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
