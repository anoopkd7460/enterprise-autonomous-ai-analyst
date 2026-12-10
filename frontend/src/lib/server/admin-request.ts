import "server-only";

import {
  backendRequest,
  BackendError,
} from "@/lib/server/backend-client";

import {
  readBoundedRequestBody,
} from "@/lib/server/upload-request";

import {
  ADMIN_PAGE_SIZE,
  MAX_ADMIN_REQUEST_BYTES,
  isPagination,
} from "@/lib/admin-validation";

import {
  isResourceId,
} from "@/lib/upload-validation";

import type { Pagination } from "@/types/admin";

const SAFE_ERRORS: Readonly<Record<number, string>> = {
  400: "The administration request is invalid.",
  401: "Your session has expired. Please sign in again.",
  403: "Administration access is not permitted.",
  404: "The requested record was not found.",
  409: "The requested change conflicts with account or access policies.",
  413: "The request exceeds the permitted size.",
  415: "JSON request data is required.",
  422: "The submitted information is invalid.",
  429: "Too many requests. Please try again later.",
  500: "Unable to complete the administration operation.",
  503: "The service is temporarily unavailable.",
  504: "The operation timed out. Please try again.",
};

export function requireAdminId(
  value: unknown,
): string {
  if (!isResourceId(value)) {
    throw new BackendError(
      400,
      "Invalid record identifier.",
    );
  }

  return value;
}

export function parseAdminPagination(
  request: Request,
): Pagination {
  const params = new URL(request.url).searchParams;

  for (const key of params.keys()) {
    if (
      !["limit", "offset"].includes(key) ||
      params.getAll(key).length !== 1
    ) {
      throw new BackendError(
        400,
        "Invalid pagination parameters.",
      );
    }
  }

  const limit = params.get("limit") ?? String(ADMIN_PAGE_SIZE);
  const offset = params.get("offset") ?? "0";

  if (!/^\d+$/.test(limit) || !/^\d+$/.test(offset)) {
    throw new BackendError(400, "Invalid pagination.");
  }

  const pagination = {
    limit: Number(limit),
    offset: Number(offset),
  };

  if (!isPagination(pagination)) {
    throw new BackendError(400, "Invalid pagination.");
  }

  return pagination;
}

export function paginationQuery(
  pagination: Pagination,
): string {
  return new URLSearchParams({
    limit: String(pagination.limit),
    offset: String(pagination.offset),
  }).toString();
}

export async function parseAdminJson<T>(
  request: Request,
  validate: (value: unknown) => value is T,
): Promise<T> {
  const contentType = (
    request.headers.get("content-type") ?? ""
  ).split(";")[0].trim().toLowerCase();

  if (contentType !== "application/json") {
    throw new BackendError(
      415,
      "JSON request data is required.",
    );
  }

  const body = await readBoundedRequestBody(
    request,
    MAX_ADMIN_REQUEST_BYTES,
  );

  let parsed: unknown;

  try {
    parsed = JSON.parse(
      new TextDecoder("utf-8", {
        fatal: true,
      }).decode(body),
    );
  } catch {
    throw new BackendError(
      400,
      "Invalid administration request.",
    );
  }

  if (!validate(parsed)) {
    throw new BackendError(
      422,
      "The submitted information is invalid.",
    );
  }

  return parsed;
}

interface AdminRequestOptions<T> {
  token: string;
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: object;
  validate: (value: unknown) => value is T;
}

export async function requestAdmin<T>(
  path: string,
  options: AdminRequestOptions<T>,
): Promise<T> {
  const response = await backendRequest(path, {
    token: options.token,
    method: options.method ?? "GET",
    timeoutMs: 30_000,
    ...(options.body !== undefined
      ? {
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(options.body),
        }
      : {}),
  });

  if (!response.ok) {
    const status = SAFE_ERRORS[response.status]
      ? response.status
      : 502;

    throw new BackendError(
      status,
      SAFE_ERRORS[status] ?? "Invalid service response.",
    );
  }

  const data: unknown = await response.json().catch(() => null);

  if (!options.validate(data)) {
    throw new BackendError(
      502,
      "Invalid administration response.",
    );
  }

  return data;
}

export function requireMatchingResponse(
  matches: boolean,
): void {
  if (!matches) {
    throw new BackendError(
      502,
      "Unexpected administration response.",
    );
  }
}
