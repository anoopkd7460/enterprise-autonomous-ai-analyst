
import "server-only";

import {
  isRecord,
} from "@/lib/response-validation";

import {
  projectAnalysisChart,
} from "@/lib/chart-projection";

import {
  backendRequest,
  BackendError,
} from "@/lib/server/backend-client";

import {
  isAnalysisResponse,
} from "@/lib/analysis-validation";

import type {
  AnalysisResponse,
} from "@/types/analysis";

const ANALYSIS_TIMEOUT_MS = 120_000;

const errorMessages: Readonly<
  Record<number, string>
> = {
  400: "The analysis request could not be processed.",
  401: "Your session has expired. Please sign in again.",
  403: "You are not authorized to perform this analysis.",
  413: "The dataset exceeds the permitted limits.",
  422: "The analysis request contains invalid information.",
  429: "Too many requests. Please try again later.",
  500: "Unable to complete the analysis.",
  503: "The AI service is temporarily unavailable.",
  504: "The analysis timed out. Please try again.",
};

export async function executeAnalysis(
  token: string,
  form: FormData,
): Promise<AnalysisResponse> {
  const response = await backendRequest(
    "/api/v1/analyze",
    {
      method: "POST",
      token,
      body: form,
      timeoutMs: ANALYSIS_TIMEOUT_MS,
    },
  );

  if (!response.ok) {
    const status =
      errorMessages[response.status]
        ? response.status
        : 502;

    throw new BackendError(
      status,
      errorMessages[status] ??
        "Unable to process the analysis response.",
    );
  }

  const rawData: unknown = await response
    .json()
    .catch(() => null);

  const data: unknown = isRecord(rawData)
    ? {
        ...rawData,
        chart: projectAnalysisChart(
          rawData.chart,
        ),
      }
    : rawData;

  if (!isAnalysisResponse(data)) {
    throw new BackendError(
      502,
      "Invalid analysis response.",
    );
  }

  return {
    question: data.question,
    answer: data.answer,
    chart: data.chart,
    dataset_metadata:
      data.dataset_metadata === null
        ? null
        : {
            filename:
              data.dataset_metadata.filename,
            rows:
              data.dataset_metadata.rows,
            columns:
              data.dataset_metadata.columns,
            numeric_columns:
              data.dataset_metadata.numeric_columns,
            missing_values:
              data.dataset_metadata.missing_values,
          },
  };
}
