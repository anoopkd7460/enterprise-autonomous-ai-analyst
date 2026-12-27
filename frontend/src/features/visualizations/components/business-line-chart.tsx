"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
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

interface BusinessLineChartProps {
  chart: ChartModel;
}

export function BusinessLineChart({
  chart,
}: BusinessLineChartProps) {
  const showDots = chart.points.length <= 100;

  return (
    <div
      role="group"
      aria-label={`${chart.title} line chart`}
      className="w-full min-w-0"
    >
      <ResponsiveContainer
        width="100%"
        height={CHART_HEIGHT}
        minWidth={0}
        debounce={100}
      >
        <LineChart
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

          <Tooltip
            content={<ChartTooltip />}
            cursor={{
              stroke: CHART_COLORS.reference,
              strokeDasharray: "4 4",
            }}
            filterNull={false}
            isAnimationActive={false}
          />


          <Line
            type="linear"
            dataKey="value"
            name={chart.seriesName}
            stroke={CHART_COLORS.line}
            strokeWidth={2.5}
            connectNulls={false}
            dot={
              showDots
                ? {
                    r: 4,
                    fill: "#FFFFFF",
                    stroke: CHART_COLORS.line,
                    strokeWidth: 2,
                  }
                : false
            }
            activeDot={{
              r: 6,
              fill: CHART_COLORS.line,
              stroke: "#FFFFFF",
              strokeWidth: 2,
            }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>

      <ChartLegend
        kind="line"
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
