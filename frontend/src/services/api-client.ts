
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (
    !path.startsWith("/api/") ||
    path.includes("..") ||
    path.includes("\\")
  ) {
    throw new ApiError(
      400,
      "Invalid API request path.",
    );
  }

  const headers = new Headers(options.headers);

  headers.set("Accept", "application/json");

  let response: Response;

  try {
    response = await fetch(path, {
      ...options,
      headers,
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    throw new ApiError(
      503,
      "Unable to connect to the application.",
    );
  }

  const data = await response
    .json()
    .catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof data?.message === "string"
        ? data.message
        : "Request failed.",
    );
  }

  if (data === null) {
    throw new ApiError(
      502,
      "Invalid application response.",
    );
  }

  return data as T;
}
