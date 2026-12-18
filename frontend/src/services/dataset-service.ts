
import {
  apiRequest,
  ApiError,
} from "@/services/api-client";

import {
  validateUploadFile,
} from "@/lib/upload-validation";

import {
  isDatasetProfileResponse,
} from "@/lib/dataset-validation";

import type {
  DatasetProfileResponse,
} from "@/types/dataset";

export async function uploadDatasetForProfiling(
  file: File,
): Promise<DatasetProfileResponse> {

  const validationError =
    validateUploadFile(
      file,
      "dataset",
    );

  if (validationError) {

    throw new ApiError(
      400,
      validationError,
    );

  }

  const form =
    new FormData();

  form.set(
    "file",
    file,
    file.name,
  );

  const response =
    await apiRequest<unknown>(
      "/api/datasets/profile",
      {
        method: "POST",
        body: form,
      },
    );

  if (
    !isDatasetProfileResponse(response)
  ) {

    throw new ApiError(
      502,
      "Invalid dataset profile response.",
    );

  }

  return response;
}
