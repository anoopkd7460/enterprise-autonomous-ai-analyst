
import "server-only";

import {
  backendRequest,
  BackendError,
} from "@/lib/server/backend-client";

const SAFE_ERRORS: Readonly<
  Record<number, string>
> = {
  400: "The request could not be processed.",
  401: "Your session has expired. Please sign in again.",
  403: "This operation is not permitted.",
  404: "The requested document was not found.",
  413: "The uploaded file exceeds the permitted limits.",
  415: "The selected file format is not supported.",
  422: "The request contains invalid information.",
  429: "Too many requests. Please try again later.",
  500: "Unable to complete the operation.",
  503: "The service is temporarily unavailable.",
  504: "The operation timed out. Please try again.",
};

interface ResourceRequestOptions<T> {
  token: string;
  method?: "GET" | "POST" | "DELETE";
  body?: FormData;
  timeoutMs?: number;
  validate: (
    value: unknown,
  ) => value is T;
}

export async function requestResource<T>(
  path: string,
  options: ResourceRequestOptions<T>,
): Promise<T> {

  const response =
    await backendRequest(
      path,
      {
        token: options.token,

        method:
          options.method ?? "GET",

        body: options.body,

        timeoutMs:
          options.timeoutMs ?? 15_000,
      },
    );

  if (!response.ok) {

    const status =
      SAFE_ERRORS[response.status]
        ? response.status
        : 502;

    throw new BackendError(
      status,

      SAFE_ERRORS[status] ??
        "Invalid backend response.",
    );

  }

  const data: unknown =
    await response.json().catch(
      () => null,
    );

  if (!options.validate(data)) {

    throw new BackendError(
      502,
      "Invalid service response.",
    );

  }

  return data;
}
