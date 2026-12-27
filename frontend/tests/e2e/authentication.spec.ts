import { expect, test } from "@playwright/test";

import {
  ACCOUNTS,
  APP_ORIGIN,
  DASHBOARD_URL,
  LOGIN_URL,
  SESSION_COOKIE,
  assertIdentity,
  assertNoSession,
  fixturePassword,
  loginAs,
  openLogin,
  requireE2ERuntime,
  submitLogin,
} from "./helpers/auth";

test.beforeEach(() => {
  requireE2ERuntime();
});

test.describe("Authentication", () => {
  for (const role of ["admin", "analyst", "viewer"] as const) {
    test(`${role} can sign in with valid credentials`, async ({
      page,
    }) => {
      await loginAs(page, role);
    });
  }

  test("Incorrect password is rejected", async ({ page }) => {
    await openLogin(page);

    const status = await submitLogin(
      page,
      ACCOUNTS.analyst,
      "Invalid-E2E-Password!",
    );

    expect(status).toBe(401);

    await expect(
      page
        .getByRole("dialog", { name: "Welcome back." })
        .getByRole("alert"),
    ).toContainText(
      "Incorrect email or password.",
    );

    await expect(page).toHaveURL(LOGIN_URL);

    await assertNoSession(page);
  });

  test("Unknown email is rejected", async ({ page }) => {
    await openLogin(page);

    const status = await submitLogin(
      page,
      "unknown-e2e@example.com",
      fixturePassword(),
    );

    expect(status).toBe(401);

    await expect(
      page
        .getByRole("dialog", { name: "Welcome back." })
        .getByRole("alert"),
    ).toContainText(
      "Incorrect email or password.",
    );

    await assertNoSession(page);
  });

  test("Inactive account cannot authenticate", async ({
    page,
  }) => {
    await openLogin(page);

    const status = await submitLogin(
      page,
      ACCOUNTS.inactive,
      fixturePassword(),
    );

    expect(status).toBe(401);

    await expect(page).toHaveURL(LOGIN_URL);

    await assertNoSession(page);
  });

  test("Empty credentials are rejected by the login API", async ({
    page,
  }) => {
    const response = await page.request.post(
      "/api/auth/login",
      {
        headers: {
          Origin: APP_ORIGIN,
        },
        data: {
          email: "",
          password: "",
        },
      },
    );

    expect(response.status()).toBe(400);

    await assertNoSession(page);
  });

  test("Session cookie is protected and survives reload", async ({
    page,
  }) => {
    await loginAs(page, "analyst");

    const cookies = await page.context().cookies(APP_ORIGIN);

    const session = cookies.find(
      (cookie) => cookie.name === SESSION_COOKIE,
    );

    expect(Boolean(session)).toBe(true);
    expect(session?.httpOnly).toBe(true);
    expect(session?.sameSite).toBe("Strict");
    expect(session?.path).toBe("/");

    const remainingSeconds =
      (session?.expires ?? 0) - Date.now() / 1000;

    expect(remainingSeconds).toBeGreaterThan(0);
    expect(remainingSeconds).toBeLessThanOrEqual(1805);

    const readableByJavaScript = await page.evaluate(
      (name) =>
        document.cookie
          .split(";")
          .some((item) =>
            item.trim().startsWith(`${name}=`),
          ),
      SESSION_COOKIE,
    );

    expect(readableByJavaScript).toBe(false);

    await page.reload();

    await expect(page).toHaveURL(DASHBOARD_URL);

    await assertIdentity(page, "analyst");
  });

  test("Logout removes session and protects dashboard", async ({
    page,
  }) => {
    await loginAs(page, "viewer");

    const response = await page.request.post(
      "/api/auth/logout",
      {
        headers: {
          Origin: APP_ORIGIN,
        },
      },
    );

    expect(response.status()).toBe(200);

    await assertNoSession(page);

    await page.goto("/dashboard");

    await expect(page).toHaveURL(LOGIN_URL);
  });

  test("Cross-origin login request is rejected", async ({
    page,
  }) => {
    const response = await page.request.post(
      "/api/auth/login",
      {
        headers: {
          Origin: "https://untrusted.example",
        },
        data: {
          email: ACCOUNTS.admin,
          password: fixturePassword(),
        },
      },
    );

    expect(response.status()).toBe(403);

    await assertNoSession(page);
  });

  test("Unauthenticated user identity request is rejected", async ({
    page,
  }) => {
    await assertNoSession(page);
  });
});
