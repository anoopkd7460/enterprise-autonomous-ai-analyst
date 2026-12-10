export type AnalyticsOperation =
  | "group_by"
  | "top_n"
  | "trend"
  | "statistics"
  | "correlation";

export type AnalyticsAggregation =
  | "sum"
  | "mean"
  | "median"
  | "min"
  | "max"
  | "count";

export type AnalyticsFrequency =
  | "month"
  | "quarter"
  | "year";

export interface AnalyticsConfiguration {
  operation: AnalyticsOperation;
  group_column?: string;
  metric_column?: string;
  aggregation?: AnalyticsAggregation;
  period_column?: string;
  frequency?: AnalyticsFrequency;
  top_n?: number;
}

export interface AnalyticsObservation {
  label: string;
  value: number | null;
}

export interface AnalyticsVisualization {
  kind: "bar" | "line";
  title: string;
  x_axis_label: string;
  y_axis_label: string;
  series_name: string;
  observations: AnalyticsObservation[];
}

export interface AnalyticsStatistics {
  column: string;
  count: number;
  mean: number | null;
  median: number | null;
  minimum: number | null;
  maximum: number | null;
  standard_deviation: number | null;
}

export interface AnalyticsCorrelation {
  columns: string[];
  values: (number | null)[][];
}

export interface AnalyticsResponse {
  operation: AnalyticsOperation;
  filename: string;
  title: string;
  total_rows: number;
  analyzed_rows: number;
  excluded_rows: number;
  visualization: AnalyticsVisualization | null;
  statistics: AnalyticsStatistics | null;
  correlation: AnalyticsCorrelation | null;
  warnings: string[];
}

export interface AnalyticsInput {
  file: File;
  configuration: AnalyticsConfiguration;
}
