
import type {
  DatasetCell,
  DatasetProfileResponse,
  DatasetProfileSummary,
  ColumnProfile,
  NumericColumnSummary,
  CategoricalColumnSummary,
  DatasetPreview,
} from "@/types/dataset";

import {
  isRecord,
  isCount,
  isFiniteNumber,
  isNullableNumber,
  isPercentage,
  isBoundedString,
  isNonEmptyString,
} from "@/lib/response-validation";

import {
  MAX_UPLOAD_BYTES,
} from "@/lib/upload-validation";

const MAX_ROWS = 100_000;

const MAX_COLUMNS = 100;

const MAX_CELLS = 2_000_000;

const MAX_PREVIEW_ROWS = 20;

const MAX_CELL_LENGTH = 250;

function isSummary(
  value: unknown,
): value is DatasetProfileSummary {

  if (!isRecord(value)) {
    return false;
  }

  const countFields = [
    "rows",
    "columns",
    "numeric_columns",
    "categorical_columns",
    "missing_values",
    "duplicate_rows",
    "completely_empty_columns",
  ];

  if (
    !countFields.every(
      (field) => isCount(value[field]),
    ) ||
    !isPercentage(value.missing_percentage)
  ) {
    return false;
  }

  const summary =
    value as unknown as DatasetProfileSummary;

  return (
    summary.rows > 0 &&
    summary.rows <= MAX_ROWS &&
    summary.columns > 0 &&
    summary.columns <= MAX_COLUMNS &&
    summary.rows * summary.columns <= MAX_CELLS &&
    summary.numeric_columns +
      summary.categorical_columns <= summary.columns &&
    summary.missing_values <=
      summary.rows * summary.columns &&
    summary.duplicate_rows <= summary.rows &&
    summary.completely_empty_columns <= summary.columns
  );
}

function isColumnProfile(
  value: unknown,
): value is ColumnProfile {

  return (
    isRecord(value) &&
    isNonEmptyString(value.name, 255) &&
    isNonEmptyString(value.dtype, 128) &&
    typeof value.category === "string" &&
    [
      "numeric",
      "categorical",
      "boolean",
      "datetime",
    ].includes(value.category) &&
    isCount(value.non_null_count) &&
    isCount(value.missing_count) &&
    isPercentage(value.missing_percentage) &&
    isCount(value.unique_count)
  );
}

function isNumericSummary(
  value: unknown,
): value is NumericColumnSummary {

  if (
    !isRecord(value) ||
    !isNonEmptyString(value.column, 255) ||
    !isCount(value.count)
  ) {
    return false;
  }

  return [
    "mean",
    "median",
    "standard_deviation",
    "minimum",
    "maximum",
    "q1",
    "q3",
  ].every(
    (field) =>
      isNullableNumber(value[field]),
  );
}

function isCategoricalSummary(
  value: unknown,
): value is CategoricalColumnSummary {

  return (
    isRecord(value) &&
    isNonEmptyString(value.column, 255) &&
    isCount(value.unique_count) &&
    Array.isArray(value.top_values) &&
    value.top_values.length <= 5 &&
    value.top_values.every(
      (item: unknown) =>
        isRecord(item) &&
        isBoundedString(
          item.value,
          MAX_CELL_LENGTH,
        ) &&
        isCount(item.count) &&
        isPercentage(item.percentage),
    )
  );
}

function isDatasetCell(
  value: unknown,
): value is DatasetCell {

  return (
    value === null ||
    typeof value === "boolean" ||
    isFiniteNumber(value) ||
    isBoundedString(
      value,
      MAX_CELL_LENGTH,
    )
  );
}

function isPreview(
  value: unknown,
): value is DatasetPreview {

  if (
    !isRecord(value) ||
    !Array.isArray(value.columns) ||
    !Array.isArray(value.records) ||
    !isCount(value.preview_rows) ||
    typeof value.truncated !== "boolean"
  ) {
    return false;
  }

  const columns = value.columns;

  return (
    columns.length > 0 &&
    columns.length <= MAX_COLUMNS &&
    columns.every(
      (column: unknown) =>
        isNonEmptyString(column, 255),
    ) &&
    new Set(columns).size === columns.length &&
    value.records.length === value.preview_rows &&
    value.preview_rows <= MAX_PREVIEW_ROWS &&
    value.records.every(
      (row: unknown) =>
        Array.isArray(row) &&
        row.length === columns.length &&
        row.every(isDatasetCell),
    )
  );
}

function hasConsistentStatistics(
  profile: DatasetProfileResponse,
): boolean {
  const {
    summary,
    column_profiles,
    numeric_summary,
    categorical_summary,
  } = profile;

  const totalMissing = column_profiles.reduce(
    (total, column) => total + column.missing_count,
    0,
  );

  const emptyColumns = column_profiles.filter(
    (column) => column.non_null_count === 0,
  ).length;

  if (
    totalMissing !== summary.missing_values ||
    emptyColumns !== summary.completely_empty_columns
  ) {
    return false;
  }

  const expectedMissingPercentage =
    totalMissing / (summary.rows * summary.columns) * 100;

  if (
    Math.abs(
      summary.missing_percentage -
      expectedMissingPercentage,
    ) > 0.005001
  ) {
    return false;
  }

  const columns = new Map(
    column_profiles.map(
      (column) => [column.name, column],
    ),
  );

  const numericNames = new Set(
    numeric_summary.map((column) => column.column),
  );

  const categoricalNames = new Set(
    categorical_summary.map((column) => column.column),
  );

  if (
    numericNames.size !== numeric_summary.length ||
    categoricalNames.size !== categorical_summary.length
  ) {
    return false;
  }

  for (const column of column_profiles) {
    const expectedPercentage =
      column.missing_count / summary.rows * 100;

    if (
      Math.abs(
        column.missing_percentage -
        expectedPercentage,
      ) > 0.005001
    ) {
      return false;
    }

    if (
      (column.category === "numeric") !==
      numericNames.has(column.name)
    ) {
      return false;
    }

    const isCategorical =
      column.category === "categorical" ||
      column.category === "boolean";

    if (
      isCategorical !==
      categoricalNames.has(column.name)
    ) {
      return false;
    }
  }

  for (const numeric of numeric_summary) {
    const column = columns.get(numeric.column);

    if (
      !column ||
      numeric.count > column.non_null_count ||
      (
        numeric.standard_deviation !== null &&
        numeric.standard_deviation < 0
      )
    ) {
      return false;
    }

    if (numeric.count === 0) {
      const statistics = [
        numeric.mean,
        numeric.median,
        numeric.standard_deviation,
        numeric.minimum,
        numeric.maximum,
        numeric.q1,
        numeric.q3,
      ];

      if (statistics.some((value) => value !== null)) {
        return false;
      }
    }

    if (
      numeric.minimum !== null &&
      numeric.maximum !== null &&
      numeric.minimum > numeric.maximum
    ) {
      return false;
    }
  }

  for (const categorical of categorical_summary) {
    const column = columns.get(categorical.column);

    if (
      !column ||
      categorical.unique_count !== column.unique_count ||
      categorical.top_values.length !==
        Math.min(5, categorical.unique_count)
    ) {
      return false;
    }

    let frequencyCount = 0;

    for (const frequency of categorical.top_values) {
      if (
        frequency.count <= 0 ||
        frequency.count > column.non_null_count
      ) {
        return false;
      }

      frequencyCount += frequency.count;

      const expectedPercentage =
        frequency.count / column.non_null_count * 100;

      if (
        Math.abs(
          frequency.percentage -
          expectedPercentage,
        ) > 0.005001
      ) {
        return false;
      }
    }

    if (frequencyCount > column.non_null_count) {
      return false;
    }

    if (
      categorical.unique_count <= 5 &&
      frequencyCount !== column.non_null_count
    ) {
      return false;
    }
  }

  return true;
}

export function isDatasetProfileResponse(
  value: unknown,
): value is DatasetProfileResponse {

  if (
    !isRecord(value) ||
    !isNonEmptyString(value.filename, 255) ||
    !isCount(value.file_size_bytes) ||
    value.file_size_bytes <= 0 ||
    value.file_size_bytes > MAX_UPLOAD_BYTES ||
    !isSummary(value.summary) ||
    !isPreview(value.preview) ||
    !Array.isArray(value.column_profiles) ||
    !Array.isArray(value.numeric_summary) ||
    !Array.isArray(value.categorical_summary) ||
    !Array.isArray(value.warnings)
  ) {
    return false;
  }

  const {
    summary,
    preview,
    column_profiles,
    numeric_summary,
    categorical_summary,
    warnings,
  } = value;

  if (
    column_profiles.length !== summary.columns ||
    preview.columns.length !== summary.columns ||
    preview.preview_rows !==
      Math.min(summary.rows, MAX_PREVIEW_ROWS) ||
    preview.truncated !==
      (summary.rows > MAX_PREVIEW_ROWS) ||
    numeric_summary.length !==
      summary.numeric_columns ||
    categorical_summary.length !==
      summary.categorical_columns ||
    warnings.length > 20
  ) {
    return false;
  }

  return (
    column_profiles.every(
      (column: unknown, index: number) =>
        isColumnProfile(column) &&
        column.name === preview.columns[index] &&
        column.non_null_count +
          column.missing_count === summary.rows &&
        column.unique_count <=
          column.non_null_count,
    ) &&
    numeric_summary.every(
      (column: unknown) =>
        isNumericSummary(column) &&
        column.count <= summary.rows &&
        preview.columns.includes(column.column),
    ) &&
    categorical_summary.every(
      (column: unknown) =>
        isCategoricalSummary(column) &&
        column.unique_count <= summary.rows &&
        preview.columns.includes(column.column),
    ) &&
    warnings.every(
      (warning: unknown) =>
        isBoundedString(warning, 1000),
    ) &&
    hasConsistentStatistics(
      value as unknown as DatasetProfileResponse,
    )
  );
}
