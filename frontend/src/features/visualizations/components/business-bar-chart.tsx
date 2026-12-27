"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ChartModel } from "@/types/chart";

import {
  ChartTooltip,
} from "@/features/visualizations/components/chart-tooltip";

import {
  ChartLegend,
} from "@/features/visualizations/components/chart-legend";

import {
  CHART_COLORS,
  CHART_HEIGHT,
  CHART_MARGIN,
  CHART_AXIS_STYLE,
} from "@/features/visualizations/lib/chart-config";

import {
  formatChartAxisValue,
  truncateChartLabel,
} from "@/features/visualizations/lib/chart-formatters";

interface BusinessBarChartProps {
  chart: ChartModel;
}

export function BusinessBarChart({
  chart,
}: BusinessBarChartProps) {
  return (
    <div
      role="group"
      aria-label={`${chart.title} bar chart`}
      className="w-full min-w-0"
    >
      <ResponsiveContainer
        width="100%"
        height={CHART_HEIGHT}
        minWidth={0}
        debounce={100}
      >
        <BarChart
          data={chart.points}
          margin={CHART_MARGIN}
          accessibilityLayer
        >
          <CartesianGrid
            stroke={CHART_COLORS.grid}
            strokeDasharray="4 4"
            vertical={false}
          />

          <XAxis
            dataKey="label"
            type="category"
            tick={CHART_AXIS_STYLE}
            tickLine={false}
            axisLine={{
              stroke: CHART_COLORS.grid,
            }}
            tickMargin={10}
            minTickGap={16}
            tickFormatter={(value) =>
              truncateChartLabel(value, 16)
            }
          />

          <YAxis
            type="number"
            tick={CHART_AXIS_STYLE}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            width={65}
            tickFormatter={formatChartAxisValue}
          />

          <ReferenceLine
            y={0}
            stroke={CHART_COLORS.reference}
          />

          <Tooltip
            content={<ChartTooltip />}
            cursor={{
              fill: "#EEECF8",
            }}
            filterNull={false}
            isAnimationActive={false}
          />


          <Bar
            dataKey="value"
            name={chart.seriesName}
            fill={CHART_COLORS.bar}
            radius={[5, 5, 0, 0]}
            maxBarSize={56}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>

      <ChartLegend
        kind="bar"
        seriesName={chart.seriesName}
      />

      <p className="mt-1 text-center text-xs text-muted-foreground break-words">
        {chart.xAxisLabel}
      </p>

      <p className="mt-1 text-center text-[11px] text-muted-foreground break-words">
        Metric: {chart.yAxisLabel}
      </p>
    </div>
  );
}
