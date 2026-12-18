import type {
  AnalyticsConfiguration,
  AnalyticsResponse,
  AnalyticsOperation,
} from "@/types/analytics";

import {
  isRecord,
  isCount,
  isNullableNumber,
  isNonEmptyString,
} from "@/lib/response-validation";

import {
  MAX_CHART_POINTS,
  MAX_CHART_LABEL_LENGTH,
} from "@/features/visualizations/lib/chart-limits";

export const MAX_CONFIGURATION_LENGTH = 4096;

export const ANALYTICS_OPERATIONS = [
  "group_by",
  "top_n",
  "trend",
  "statistics",
  "correlation",
] as const;

export const ANALYTICS_AGGREGATIONS = [
  "sum",
  "mean",
  "median",
  "min",
  "max",
  "count",
] as const;

export const ANALYTICS_FREQUENCIES = [
  "month",
  "quarter",
  "year",
] as const;

const CONFIGURATION_KEYS = new Set([
  "operation",
  "group_column",
  "metric_column",
  "aggregation",
  "period_column",
  "frequency",
  "top_n",
]);

function isAllowedValue(
  value: unknown,
  options: readonly string[],
): boolean {
  return (
    typeof value === "string" &&
    options.includes(value)
  );
}

function isOperation(
  value: unknown,
): value is AnalyticsOperation {
  return isAllowedValue(
    value,
    ANALYTICS_OPERATIONS,
  );
}

function isColumn(value: unknown): value is string {
  return (
    isNonEmptyString(value, 255) &&
    value === value.trim() &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

export function isAnalyticsConfiguration(
  value: unknown,
): value is AnalyticsConfiguration {
  if (!isRecord(value)) {
    return false;
  }

  if (
    Object.keys(value).some(
      (key) => !CONFIGURATION_KEYS.has(key),
    )
  ) {
    return false;
  }

  if (!isOperation(value.operation)) {
    return false;
  }

  for (const column of [
    value.group_column,
    value.metric_column,
    value.period_column,
  ]) {
    if (
      column !== undefined &&
      !isColumn(column)
    ) {
      return false;
    }
  }

  if (
    value.aggregation !== undefined &&
    !isAllowedValue(
      value.aggregation,
      ANALYTICS_AGGREGATIONS,
    )
  ) {
    return false;
  }

  if (
    value.frequency !== undefined &&
    !isAllowedValue(
      value.frequency,
      ANALYTICS_FREQUENCIES,
    )
  ) {
    return false;
  }

  if (
    value.top_n !== undefined &&
    (
      !isCount(value.top_n) ||
      value.top_n < 1 ||
      value.top_n > 100
    )
  ) {
    return false;
  }

  switch (value.operation) {
    case "group_by":
    case "top_n":
      return (
        isColumn(value.group_column) &&
        isColumn(value.metric_column) &&
        value.group_column !== value.metric_column &&
        value.period_column === undefined
      );

    case "trend":
      return (
        isColumn(value.period_column) &&
        isColumn(value.metric_column) &&
        value.period_column !== value.metric_column &&
        value.group_column === undefined
      );

    case "statistics":
      return (
        isColumn(value.metric_column) &&
        value.group_column === undefined &&
        value.period_column === undefined
      );

    case "correlation":
      return (
        value.group_column === undefined &&
        value.metric_column === undefined &&
        value.period_column === undefined
      );

    default:
      return false;
  }
}

function isVisualization(
  value: unknown,
  expectedKind: "bar" | "line",
): boolean {
  if (!isRecord(value)) {
    return false;
  }

  return (
    value.kind === expectedKind &&
    isNonEmptyString(value.title, 300) &&
    isNonEmptyString(value.x_axis_label, 150) &&
    isNonEmptyString(value.y_axis_label, 150) &&
    isNonEmptyString(value.series_name, 150) &&
    Array.isArray(value.observations) &&
    value.observations.length >= 1 &&
    value.observations.length <= MAX_CHART_POINTS &&
    value.observations.every(
      (point) =>
        isRecord(point) &&
        isNonEmptyString(
          point.label,
          MAX_CHART_LABEL_LENGTH,
        ) &&
        !/[\u0000-\u001f\u007f]/.test(point.label) &&
        isNullableNumber(point.value),
    ) &&
    value.observations.some(
      (point) => point.value !== null,
    ) &&
    new Set(
      value.observations.map(
        (point) => point.label,
      ),
    ).size === value.observations.length
  );
}

function isStatistics(
  value: unknown,
  analyzedRows: number,
): boolean {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isColumn(value.column) &&
    isCount(value.count) &&
    value.count === analyzedRows &&
    value.count > 0 &&
    isNullableNumber(value.mean) &&
    isNullableNumber(value.median) &&
    isNullableNumber(value.minimum) &&
    isNullableNumber(value.maximum) &&
    isNullableNumber(value.standard_deviation) &&
    (
      value.standard_deviation === null ||
      value.standard_deviation >= 0
    ) &&
    (
      value.minimum === null ||
      value.maximum === null ||
      value.minimum <= value.maximum
    ) &&
    (
      value.count !== 1 ||
      value.standard_deviation === null
    )
  );
}

function isCorrelation(
  value: unknown,
): boolean {
  if (!isRecord(value)) {
    return false;
  }

  const columns = value.columns;
  const values = value.values;

  if (
    !Array.isArray(columns) ||
    columns.length < 2 ||
    columns.length > 30 ||
    !columns.every(isColumn) ||
    new Set(columns).size !== columns.length ||
    !Array.isArray(values) ||
    values.length !== columns.length
  ) {
    return false;
  }

  return values.every(
    (row) =>
      Array.isArray(row) &&
      row.length === columns.length &&
      row.every(
        (coefficient) =>
          isNullableNumber(coefficient) &&
          (
            coefficient === null ||
            (
              coefficient >= -1 &&
              coefficient <= 1
            )
          ),
      ),
  );
}

export function isAnalyticsResponse(
  value: unknown,
): value is AnalyticsResponse {
  if (
    !isRecord(value) ||
    !isOperation(value.operation) ||
    !isNonEmptyString(value.filename, 255) ||
    !isNonEmptyString(value.title, 300) ||
    !isCount(value.total_rows) ||
    value.total_rows > 100_000 ||
    !isCount(value.analyzed_rows) ||
    value.analyzed_rows === 0 ||
    !isCount(value.excluded_rows) ||
    value.analyzed_rows + value.excluded_rows !==
      value.total_rows ||
    !Array.isArray(value.warnings) ||
    value.warnings.length > 20 ||
    !value.warnings.every(
      (warning) =>
        isNonEmptyString(warning, 1000),
    )
  ) {
    return false;
  }

  switch (value.operation) {
    case "group_by":
    case "top_n":
      return (
        isVisualization(value.visualization, "bar") &&
        value.statistics === null &&
        value.correlation === null &&
        (
          value.operation !== "top_n" ||
          (
            isRecord(value.visualization) &&
            Array.isArray(
              value.visualization.observations,
            ) &&
            value.visualization.observations.length <= 100
          )
        )
      );

    case "trend":
      return (
        isVisualization(value.visualization, "line") &&
        value.statistics === null &&
        value.correlation === null
      );

    case "statistics":
      return (
        isStatistics(
          value.statistics,
          value.analyzed_rows,
        ) &&
        value.visualization === null &&
        value.correlation === null
      );

    case "correlation":
      return (
        value.analyzed_rows >= 2 &&
        isCorrelation(value.correlation) &&
        value.visualization === null &&
        value.statistics === null
      );

    default:
      return false;
  }
}
