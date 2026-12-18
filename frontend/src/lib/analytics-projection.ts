import type {
  AnalyticsResponse,
  AnalyticsVisualization,
} from "@/types/analytics";

import type { ChartModel } from "@/types/chart";

export function projectAnalyticsResponse(
  result: AnalyticsResponse,
): AnalyticsResponse {
  return {
    operation: result.operation,
    filename: result.filename,
    title: result.title,
    total_rows: result.total_rows,
    analyzed_rows: result.analyzed_rows,
    excluded_rows: result.excluded_rows,

    visualization: result.visualization
      ? {
          kind: result.visualization.kind,
          title: result.visualization.title,
          x_axis_label: result.visualization.x_axis_label,
          y_axis_label: result.visualization.y_axis_label,
          series_name: result.visualization.series_name,
          observations: result.visualization.observations.map(
            (point) => ({
              label: point.label,
              value: point.value,
            }),
          ),
        }
      : null,

    statistics: result.statistics
      ? {
          column: result.statistics.column,
          count: result.statistics.count,
          mean: result.statistics.mean,
          median: result.statistics.median,
          minimum: result.statistics.minimum,
          maximum: result.statistics.maximum,
          standard_deviation:
            result.statistics.standard_deviation,
        }
      : null,

    correlation: result.correlation
      ? {
          columns: [...result.correlation.columns],
          values: result.correlation.values.map(
            (row) => [...row],
          ),
        }
      : null,

    warnings: [...result.warnings],
  };
}

export function toAnalyticsChartModel(
  visualization: AnalyticsVisualization,
): ChartModel {
  return {
    kind: visualization.kind,
    title: visualization.title,
    xAxisLabel: visualization.x_axis_label,
    yAxisLabel: visualization.y_axis_label,
    seriesName: visualization.series_name,
    points: visualization.observations.map(
      (point) => ({
        label: point.label,
        value: point.value,
      }),
    ),
  };
}
