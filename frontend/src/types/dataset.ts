export type DatasetCell =
  | string
  | number
  | boolean
  | null;

export type ColumnCategory =
  | "numeric"
  | "categorical"
  | "boolean"
  | "datetime";

export interface DatasetProfileSummary {
  rows: number;
  columns: number;
  numeric_columns: number;
  categorical_columns: number;
  missing_values: number;
  missing_percentage: number;
  duplicate_rows: number;
  completely_empty_columns: number;
}

export interface ColumnProfile {
  name: string;
  dtype: string;
  category: ColumnCategory;
  non_null_count: number;
  missing_count: number;
  missing_percentage: number;
  unique_count: number;
}

export interface NumericColumnSummary {
  column: string;
  count: number;
  mean: number | null;
  median: number | null;
  standard_deviation: number | null;
  minimum: number | null;
  maximum: number | null;
  q1: number | null;
  q3: number | null;
}

export interface CategoryFrequency {
  value: string;
  count: number;
  percentage: number;
}

export interface CategoricalColumnSummary {
  column: string;
  unique_count: number;
  top_values: CategoryFrequency[];
}

export interface DatasetPreview {
  columns: string[];
  records: DatasetCell[][];
  preview_rows: number;
  truncated: boolean;
}

export interface DatasetProfileResponse {
  filename: string;
  file_size_bytes: number;
  summary: DatasetProfileSummary;
  column_profiles: ColumnProfile[];
  numeric_summary: NumericColumnSummary[];
  categorical_summary: CategoricalColumnSummary[];
  preview: DatasetPreview;
  warnings: string[];
}