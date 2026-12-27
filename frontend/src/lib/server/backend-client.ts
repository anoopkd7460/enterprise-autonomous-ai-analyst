
import "server-only";

export class BackendError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "BackendError";
  }
}

function getBackendUrl(): string {
  const configuredUrl = process.env.BACKEND_API_URL;

  if (!configuredUrl) {
    throw new BackendError(
      503,
      "Backend service is not configured.",
    );
  }

  let url: URL;

  try {
    url = new URL(configuredUrl);
  } catch {
    throw new BackendError(
      503,
      "Backend configuration is invalid.",
    );
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new BackendError(
      503,
      "Backend configuration is invalid.",
    );
  }

  return url.origin;
}

interface BackendRequestOptions extends RequestInit {
  token?: string;
  timeoutMs?: number;
}

export async function backendRequest(
  path: string,
  options: BackendRequestOptions = {},
): Promise<Response> {
  if (
    !path.startsWith("/api/v1/") ||
    path.includes("..") ||
    path.includes("\\")
  ) {
    throw new BackendError(
      500,
      "Invalid backend request path.",
    );
  }

  const {
    token,
    timeoutMs = 10000,
    ...requestOptions
  } = options;

  const headers = new Headers(
    requestOptions.headers,
  );

  headers.set("Accept", "application/json");

  if (token) {
    headers.set(
      "Authorization",
      `Bearer ${token}`,
    );
  }

  const backendUrl = getBackendUrl();

  try {
    return await fetch(
      `${backendUrl}${path}`,
      {
        ...requestOptions,
        headers,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "TimeoutError"
    ) {
      throw new BackendError(
        504,
        "The operation timed out. Please try again.",
      );
    }

    throw new BackendError(
      503,
      "Backend service is unavailable.",
    );
  }
}
