
import "server-only";

import {
  backendRequest,
} from "@/lib/server/backend-client";

export type BackendHealth =
  | "healthy"
  | "degraded"
  | "unavailable";

export async function getBackendHealth():
  Promise<BackendHealth> {
  try {
    const response = await backendRequest(
      "/api/v1/health",
      {
        method: "GET",
        timeoutMs: 3000,
      },
    );

    if (!response.ok) {
      return "unavailable";
    }

    const data: unknown = await response
      .json()
      .catch(() => null);

    if (
      typeof data !== "object" ||
      data === null ||
      !("status" in data)
    ) {
      return "degraded";
    }

    return data.status === "healthy"
      ? "healthy"
      : "degraded";

  } catch {
    return "unavailable";
  }
}
