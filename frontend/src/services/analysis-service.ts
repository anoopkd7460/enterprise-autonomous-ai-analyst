
import {
  apiRequest,
  ApiError,
} from "@/services/api-client";

import {
  isAnalysisResponse,
  validateDatasetFile,
  validateQuestion,
} from "@/lib/analysis-validation";

import type {
  AnalysisInput,
  AnalysisResponse,
} from "@/types/analysis";

export async function runAnalysis(
  input: AnalysisInput,
): Promise<AnalysisResponse> {
  const questionError =
    validateQuestion(input.question);

  if (questionError) {
    throw new ApiError(
      400,
      questionError,
    );
  }

  const form = new FormData();
  if (input.source_id) form.set("source_id", input.source_id);

  form.set(
    "question",
    input.question.trim(),
  );

  if (input.file) {
    const fileError =
      validateDatasetFile(input.file);

    if (fileError) {
      throw new ApiError(
        400,
        fileError,
      );
    }

    form.set(
      "file",
      input.file,
      input.file.name,
    );
  }

  const response = await apiRequest<unknown>(
    "/api/analysis",
    {
      method: "POST",
      body: form,
    },
  );

  if (!isAnalysisResponse(response)) {
    throw new ApiError(
      502,
      "Invalid analysis response.",
    );
  }

  return response;
}
