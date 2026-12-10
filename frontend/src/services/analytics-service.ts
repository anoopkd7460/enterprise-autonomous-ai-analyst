import type {
  AnalyticsInput,
  AnalyticsResponse,
} from "@/types/analytics";

import {
  apiRequest,
  ApiError,
} from "@/services/api-client";

import {
  validateUploadFile,
} from "@/lib/upload-validation";

import {
  MAX_CONFIGURATION_LENGTH,
  isAnalyticsConfiguration,
  isAnalyticsResponse,
} from "@/lib/analytics-validation";

import {
  projectAnalyticsResponse,
} from "@/lib/analytics-projection";

export async function runDatasetAnalytics(
  input: AnalyticsInput,
): Promise<AnalyticsResponse> {
  const fileError = validateUploadFile(
    input.file,
    "dataset",
  );

  if (fileError) {
    throw new ApiError(400, fileError);
  }

  if (!isAnalyticsConfiguration(input.configuration)) {
    throw new ApiError(
      400,
      "Invalid analytics configuration.",
    );
  }

  const configuration = JSON.stringify(
    input.configuration,
  );

  if (configuration.length > MAX_CONFIGURATION_LENGTH) {
    throw new ApiError(
      400,
      "Analytics configuration is too large.",
    );
  }

  const form = new FormData();

  form.set(
    "file",
    input.file,
    input.file.name,
  );

  form.set(
    "configuration",
    configuration,
  );

  const response = await apiRequest<unknown>(
    "/api/analytics",
    {
      method: "POST",
      body: form,
    },
  );

  if (
    !isAnalyticsResponse(response) ||
    response.operation !== input.configuration.operation ||
    response.filename !== input.file.name.trim()
  ) {
    throw new ApiError(
      502,
      "Invalid analytics response.",
    );
  }

  return projectAnalyticsResponse(response);
}
