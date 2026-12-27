import type { ChartKind } from "@/types/chart";

import {
  CHART_COLORS,
} from "@/features/visualizations/lib/chart-config";

interface ChartLegendProps {
  kind: ChartKind;
  seriesName: string;
}

export function ChartLegend({
  kind,
  seriesName,
}: ChartLegendProps) {
  const color =
    kind === "bar"
      ? CHART_COLORS.bar
      : CHART_COLORS.line;

  return (
    <div
      role="group"
      aria-label="Chart legend"
      className="flex items-center justify-center gap-2 px-3 py-2"
    >
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
      />

      <span className="break-words text-xs font-medium text-muted-foreground">
        {seriesName}
      </span>
    </div>
  );
}
