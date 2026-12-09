
import "server-only";

import { NextResponse } from "next/server";

import { BackendError } from "@/lib/server/backend-client";

import { isTrustedOrigin } from "@/lib/auth-validation";

export function jsonResponse(
  data: unknown,
  status = 200,
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "Pragma": "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function validateRequestOrigin(
  request: Request,
): void {
  const configuredOrigin = process.env.APP_ORIGIN;

  if (!configuredOrigin) {
    throw new BackendError(
      503,
      "Application origin is not configured.",
    );
  }

  if (
    !isTrustedOrigin(
      request.headers.get("Origin"),
      configuredOrigin,
    )
  ) {
    throw new BackendError(
      403,
      "Request origin is not allowed.",
    );
  }
}

export function errorResponse(
  error: unknown,
) {
  if (error instanceof BackendError) {
    return jsonResponse(
      { message: error.message },
      error.status,
    );
  }

  return jsonResponse(
    {
      message:
        "An unexpected application error occurred.",
    },
    500,
  );
}
