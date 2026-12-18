
import {
  fetchCurrentUser,
} from "@/lib/server/auth-service";

import {
  BackendError,
} from "@/lib/server/backend-client";

import {
  clearSession,
  getSessionToken,
} from "@/lib/server/session";

import {
  errorResponse,
  jsonResponse,
} from "@/lib/server/http";

export async function GET() {
  try {
    const token = await getSessionToken();

    if (!token) {
      return jsonResponse(
        { message: "Authentication required." },
        401,
      );
    }

    const user = await fetchCurrentUser(token);

    return jsonResponse({ user });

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
