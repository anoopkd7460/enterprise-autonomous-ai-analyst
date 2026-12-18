
import type {
  DatasetProfileResponse,
} from "@/types/dataset";

export function projectDatasetProfile(
  response: DatasetProfileResponse,
): DatasetProfileResponse {
  return {
    filename: response.filename,
    file_size_bytes: response.file_size_bytes,

    summary: {
      rows: response.summary.rows,
      columns: response.summary.columns,
      numeric_columns: response.summary.numeric_columns,
      categorical_columns: response.summary.categorical_columns,
      missing_values: response.summary.missing_values,
      missing_percentage: response.summary.missing_percentage,
      duplicate_rows: response.summary.duplicate_rows,
      completely_empty_columns:
        response.summary.completely_empty_columns,
    },

    column_profiles: response.column_profiles.map(
      (column) => ({
        name: column.name,
        dtype: column.dtype,
        category: column.category,
        non_null_count: column.non_null_count,
        missing_count: column.missing_count,
        missing_percentage: column.missing_percentage,
        unique_count: column.unique_count,
      }),
    ),

    numeric_summary: response.numeric_summary.map(
      (column) => ({
        column: column.column,
        count: column.count,
        mean: column.mean,
        median: column.median,
        standard_deviation: column.standard_deviation,
        minimum: column.minimum,
        maximum: column.maximum,
        q1: column.q1,
        q3: column.q3,
      }),
    ),

    categorical_summary: response.categorical_summary.map(
      (column) => ({
        column: column.column,
        unique_count: column.unique_count,

        top_values: column.top_values.map(
          (item) => ({
            value: item.value,
            count: item.count,
            percentage: item.percentage,
          }),
        ),
      }),
    ),

    preview: {
      columns: [...response.preview.columns],

      records: response.preview.records.map(
        (record) => [...record],
      ),

      preview_rows: response.preview.preview_rows,
      truncated: response.preview.truncated,
    },

    warnings: [...response.warnings],
  };
}
