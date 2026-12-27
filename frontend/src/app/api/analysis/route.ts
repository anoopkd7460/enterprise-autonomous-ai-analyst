
import {
  BackendError,
} from "@/lib/server/backend-client";

import {
  getSessionToken,
  clearSession,
} from "@/lib/server/session";

import {
  fetchCurrentUser,
} from "@/lib/server/auth-service";

import {
  errorResponse,
  jsonResponse,
  validateRequestOrigin,
} from "@/lib/server/http";

import {
  hasPermission,
} from "@/lib/permissions";

import {
  parseAnalysisRequest,
} from "@/lib/server/analysis-request";

import {
  executeAnalysis,
} from "@/lib/server/analysis-service";

export const runtime = "nodejs";

export async function POST(
  request: Request,
) {
  try {
    validateRequestOrigin(request);

    const token = await getSessionToken();

    if (!token) {
      throw new BackendError(
        401,
        "Authentication is required.",
      );
    }

    const user =
      await fetchCurrentUser(token);

    if (
      !hasPermission(
        user.role,
        "run_analysis",
      )
    ) {
      throw new BackendError(
        403,
        "Analysis execution is not permitted.",
      );
    }

    const form =
      await parseAnalysisRequest(request);

    const result =
      await executeAnalysis(token, form);

    return jsonResponse(result);

  } catch (error) {
    if (
      error instanceof BackendError &&
      error.status === 401
    ) {
      await clearSession();
    }

    return errorResponse(error);
  }
}
