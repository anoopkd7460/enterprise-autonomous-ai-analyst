
import type {
  AnalysisResponse,
  DatasetMetadata,
} from "@/types/analysis";

export const MIN_QUESTION_LENGTH = 3;
export const MAX_QUESTION_LENGTH = 4000;

export const MAX_DATASET_BYTES =
  10 * 1024 * 1024;

export const MAX_ANALYSIS_REQUEST_BYTES =
  MAX_DATASET_BYTES + 64 * 1024;

export function validateQuestion(
  value: unknown,
): string | null {
  if (typeof value !== "string") {
    return "Enter a valid business question.";
  }

  const question = value.trim();

  if (question.length < MIN_QUESTION_LENGTH) {
    return "Enter at least three characters.";
  }

  if (question.length > MAX_QUESTION_LENGTH) {
    return "Question must not exceed 4000 characters.";
  }

  return null;
}

export function validateDatasetFile(
  file: File,
): string | null {
  if (
    !file.name.toLowerCase().endsWith(".csv")
  ) {
    return "Only CSV datasets are supported here.";
  }

  if (file.name.length > 255) {
    return "Dataset filename is too long.";
  }

  if (file.size === 0) {
    return "The selected dataset is empty.";
  }

  if (file.size > MAX_DATASET_BYTES) {
    return "Dataset size must not exceed 10 MiB.";
  }

  return null;
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isNullableCount(
  value: unknown,
): value is number | null {
  return (
    value === null ||
    (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
    )
  );
}

export function isDatasetMetadata(
  value: unknown,
): value is DatasetMetadata {
  if (!isRecord(value)) {
    return false;
  }

  return (
    (
      value.filename === null ||
      typeof value.filename === "string"
    ) &&
    isNullableCount(value.rows) &&
    isNullableCount(value.columns) &&
    isNullableCount(value.numeric_columns) &&
    isNullableCount(value.missing_values)
  );
}

export function isAnalysisResponse(
  value: unknown,
): value is AnalysisResponse {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.question === "string" &&
    typeof value.answer === "string" &&
    value.answer.trim().length > 0 &&
    (
      value.chart === null ||
      isRecord(value.chart)
    ) &&
    (
      value.dataset_metadata === null ||
      isDatasetMetadata(
        value.dataset_metadata,
      )
    )
  );
}
