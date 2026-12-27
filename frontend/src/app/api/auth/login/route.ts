
import {
  authenticate,
  fetchCurrentUser,
} from "@/lib/server/auth-service";

import {
  createSession,
} from "@/lib/server/session";

import {
  parseLoginCredentials,
} from "@/lib/auth-validation";

import {
  errorResponse,
  jsonResponse,
  validateRequestOrigin,
} from "@/lib/server/http";

export async function POST(request: Request) {
  try {
    validateRequestOrigin(request);

    const contentType =
      request.headers.get("Content-Type");

    if (
      !contentType
        ?.toLowerCase()
        .startsWith("application/json")
    ) {
      return jsonResponse(
        { message: "JSON request required." },
        415,
      );
    }

    const body: unknown =
      await request.json().catch(() => null);

    const credentials =
      parseLoginCredentials(body);

    if (!credentials) {
      return jsonResponse(
        {
          message:
            "Valid email and password are required.",
        },
        400,
      );
    }

    const tokenResponse =
      await authenticate(credentials);

    const user = await fetchCurrentUser(
      tokenResponse.access_token,
    );

    await createSession(
      tokenResponse.access_token,
    );

    return jsonResponse({ user });

  } catch (error) {
    return errorResponse(error);
  }
}
