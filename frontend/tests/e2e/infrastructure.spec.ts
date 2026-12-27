import { expect, test } from "@playwright/test";

test.beforeEach(() => {
  if (
    process.env.E2E_RUNTIME_ACTIVE !== "1" ||
    !process.env.E2E_USER_PASSWORD
  ) {
    throw new Error(
      "Run E2E tests through scripts/e2e/run-e2e.ps1",
    );
  }
});

test.describe("Isolated application infrastructure", () => {
  test("FastAPI health endpoint is available", async ({ request }) => {
    const response = await request.get(
      "http://127.0.0.1:8100/api/v1/health",
    );

    expect(response.status()).toBe(200);

    const body = await response.json();

    expect(body.status).toBe("healthy");
    expect(body.service).toBe(
      "enterprise-autonomous-ai-analyst",
    );
  });

  test("Chromium can load the login page", async ({ page }) => {
    const response = await page.goto("/login");

    expect(response).not.toBeNull();
    expect(response?.status()).toBe(200);

    await expect(page).toHaveURL("http://127.0.0.1:3100/?login=1");

    await expect(page.locator("body")).toBeVisible();
  });

  test("Unauthenticated dashboard access redirects to login", async ({
    page,
  }) => {
    await page.goto("/dashboard");

    await expect(page).toHaveURL("http://127.0.0.1:3100/?login=1");
  });

  test("Unauthenticated admin access redirects to login", async ({
    page,
  }) => {
    await page.goto("/users");

    await expect(page).toHaveURL("http://127.0.0.1:3100/?login=1");
  });
});
