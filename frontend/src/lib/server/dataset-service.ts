import "server-only";

import type {
  DatasetProfileResponse,
} from "@/types/dataset";

import {
  isDatasetProfileResponse,
} from "@/lib/dataset-validation";

import {
  requestResource,
} from "@/lib/server/resource-client";

export async function profileDataset(
  token: string,
  form: FormData,
): Promise<DatasetProfileResponse> {

  return requestResource(
    "/api/v1/datasets/profile",
    {
      token,
      method: "POST",
      body: form,
      timeoutMs: 60_000,
      validate: isDatasetProfileResponse,
    },
  );
}