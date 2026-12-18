
import {
  clearSession,
} from "@/lib/server/session";

import {
  errorResponse,
  jsonResponse,
  validateRequestOrigin,
} from "@/lib/server/http";

export async function POST(request: Request) {
  try {
    validateRequestOrigin(request);

    await clearSession();

    return jsonResponse({
      message: "Logged out successfully.",
    });

  } catch (error) {
    return errorResponse(error);
  }
}
