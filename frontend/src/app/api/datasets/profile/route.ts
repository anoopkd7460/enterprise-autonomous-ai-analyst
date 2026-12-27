import {
  projectDatasetProfile,
} from "@/lib/dataset-projection";

import {
  authorizeApiRequest,
  authorizedApiError,
} from "@/lib/server/authorize-api";

import {
  parseFileUpload,
} from "@/lib/server/upload-request";

import {
  profileDataset,
} from "@/lib/server/dataset-service";

import {
  jsonResponse,
} from "@/lib/server/http";

export const runtime = "nodejs";

export async function POST(
  request: Request,
) {

  try {

    const { token } =
      await authorizeApiRequest(
        request,
        "run_analysis",
      );

    const form =
      await parseFileUpload(
        request,
        "dataset",
      );

    const result =
      await profileDataset(
        token,
        form,
      );

    return jsonResponse(projectDatasetProfile(result));

  } catch (error) {

    return authorizedApiError(error);

  }
}