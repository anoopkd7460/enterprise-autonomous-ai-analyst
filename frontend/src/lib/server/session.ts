
import "server-only";

import { cookies } from "next/headers";

const SESSION_COOKIE = "analyst_session";

const SESSION_DURATION_SECONDS = 30 * 60;

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
  };
}

export async function createSession(
  token: string,
): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(
    SESSION_COOKIE,
    token,
    {
      ...getCookieOptions(),
      maxAge: SESSION_DURATION_SECONDS,
    },
  );
}

export async function getSessionToken():
  Promise<string | null> {
  const cookieStore = await cookies();

  return (
    cookieStore.get(SESSION_COOKIE)?.value ??
    null
  );
}

export async function clearSession():
  Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(
    SESSION_COOKIE,
    "",
    {
      ...getCookieOptions(),
      maxAge: 0,
    },
  );
}
