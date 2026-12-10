import {
  authorizeApiRequest,
  authorizedApiError,
} from "@/lib/server/authorize-api";

import {
  BackendError,
} from "@/lib/server/backend-client";

import {
  parseBoundedMultipart,
} from "@/lib/server/upload-request";

import {
  requestResource,
} from "@/lib/server/resource-client";

import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_REQUEST_BYTES,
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

import {
  jsonResponse,
} from "@/lib/server/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { token } = await authorizeApiRequest(
      request,
      "run_analysis",
    );

    const incoming = await parseBoundedMultipart(
      request,
      MAX_UPLOAD_REQUEST_BYTES,
    );

    for (const key of incoming.keys()) {
      if (
        key !== "file" &&
        key !== "configuration"
      ) {
        throw new BackendError(
          400,
          "Unexpected analytics request field.",
        );
      }
    }

    if (
      incoming.getAll("file").length !== 1 ||
      incoming.getAll("configuration").length !== 1
    ) {
      throw new BackendError(
        400,
        "Exactly one dataset and configuration are required.",
      );
    }

    const file = incoming.get("file");
    const configuration = incoming.get("configuration");

    if (!(file instanceof File)) {
      throw new BackendError(
        400,
        "Invalid dataset attachment.",
      );
    }

    const fileError = validateUploadFile(
      file,
      "dataset",
    );

    if (fileError) {
      throw new BackendError(
        file.size > MAX_UPLOAD_BYTES ? 413 : 400,
        fileError,
      );
    }

    if (
      typeof configuration !== "string" ||
      configuration.length === 0 ||
      configuration.length > MAX_CONFIGURATION_LENGTH
    ) {
      throw new BackendError(
        400,
        "Invalid analytics configuration.",
      );
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(configuration);
    } catch {
      throw new BackendError(
        422,
        "Invalid analytics configuration.",
      );
    }

    if (!isAnalyticsConfiguration(parsed)) {
      throw new BackendError(
        422,
        "Invalid analytics configuration.",
      );
    }

    const form = new FormData();

    form.set("file", file, file.name);
    form.set(
      "configuration",
      JSON.stringify(parsed),
    );

    const result = await requestResource(
      "/api/v1/analytics/execute",
      {
        token,
        method: "POST",
        body: form,
        timeoutMs: 60_000,
        validate: isAnalyticsResponse,
      },
    );

    if (
      result.operation !== parsed.operation ||
      result.filename !== file.name.trim() ||
      (
        parsed.operation === "top_n" &&
        result.visualization !== null &&
        result.visualization.observations.length >
          (parsed.top_n ?? 10)
      ) ||
      (
        parsed.operation === "statistics" &&
        result.statistics?.column !== parsed.metric_column
      )
    ) {
      throw new BackendError(
        502,
        "Unexpected analytics response.",
      );
    }

    return jsonResponse(
      projectAnalyticsResponse(result),
    );
  } catch (error) {
    return authorizedApiError(error);
  }
}
