import { expect, type Page } from "@playwright/test";

export const APP_ORIGIN = "http://127.0.0.1:3100";

export const LOGIN_URL = `${APP_ORIGIN}/?login=1`;

export const DASHBOARD_URL = `${APP_ORIGIN}/dashboard`;

export const SESSION_COOKIE = "analyst_session";

export const ACCOUNTS = {
  admin: "admin@example.com",
  analyst: "analyst@example.com",
  viewer: "viewer@example.com",
  inactive: "inactive@example.com",
} as const;

export type ActiveRole = "admin" | "analyst" | "viewer";

export function requireE2ERuntime(): void {
  if (
    process.env.E2E_RUNTIME_ACTIVE !== "1" ||
    !process.env.E2E_USER_PASSWORD
  ) {
    throw new Error(
      "Run tests through scripts/e2e/run-e2e.ps1",
    );
  }
}

export function fixturePassword(): string {
  requireE2ERuntime();

  return process.env.E2E_USER_PASSWORD!;
}

export async function openLogin(page: Page): Promise<void> {
  requireE2ERuntime();

  await page.goto("/login");

  await expect(page).toHaveURL(LOGIN_URL);

  const dialog = page.getByRole("dialog", {
    name: "Welcome back.",
  });

  await expect(dialog).toBeVisible();

  await expect(
    dialog.getByLabel("Email address"),
  ).toBeVisible();

  await expect(
    dialog.getByLabel("Password", { exact: true }),
  ).toHaveAttribute("type", "password");
}

export async function submitLogin(
  page: Page,
  email: string,
  password: string,
): Promise<number> {
  const dialog = page.getByRole("dialog", {
    name: "Welcome back.",
  });

  await dialog.getByLabel("Email address").fill(email);

  try {
    await dialog
      .getByLabel("Password", { exact: true })
      .fill(password);
  } catch {
    throw new Error("Unable to populate password field.");
  }

  const responsePromise = page.waitForResponse(
    (response) =>
      response.url() === `${APP_ORIGIN}/api/auth/login` &&
      response.request().method() === "POST",
  );

  const [response] = await Promise.all([
    responsePromise,
    dialog.getByRole("button", {
      name: "Sign in",
      exact: true,
    }).click(),
  ]);

  return response.status();
}

export async function assertIdentity(
  page: Page,
  role: ActiveRole,
): Promise<void> {
  const response = await page.request.get("/api/auth/me");

  expect(response.status()).toBe(200);

  const body = await response.json();

  expect(body.user.email).toBe(ACCOUNTS[role]);
  expect(body.user.role).toBe(role);
  expect(body.user.is_active).toBe(true);
  expect(typeof body.user.id).toBe("string");
  expect(body.user.id.length).toBeGreaterThan(0);

  expect(
    Object.prototype.hasOwnProperty.call(
      body,
      "access_token",
    ),
  ).toBe(false);

  expect(
    Object.prototype.hasOwnProperty.call(
      body.user,
      "password_hash",
    ),
  ).toBe(false);
}

export async function loginAs(
  page: Page,
  role: ActiveRole,
): Promise<void> {
  await openLogin(page);

  const status = await submitLogin(
    page,
    ACCOUNTS[role],
    fixturePassword(),
  );

  expect(status).toBe(200);

  await expect(page).toHaveURL(DASHBOARD_URL);

  await assertIdentity(page, role);
}

export async function assertNoSession(
  page: Page,
): Promise<void> {
  const cookies = await page.context().cookies(APP_ORIGIN);

  expect(
    cookies.some(
      (cookie) =>
        cookie.name === SESSION_COOKIE &&
        cookie.value.length > 0,
    ),
  ).toBe(false);

  const response = await page.request.get("/api/auth/me");

  expect(response.status()).toBe(401);
}
