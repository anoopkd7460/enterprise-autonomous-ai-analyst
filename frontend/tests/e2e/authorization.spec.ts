import { expect, test } from "@playwright/test";

import {
  APP_ORIGIN,
  DASHBOARD_URL,
  loginAs,
  requireE2ERuntime,
} from "./helpers/auth";

test.beforeEach(() => {
  requireE2ERuntime();
});

const adminPages = [
  "/users",
  "/resources",
  "/admin/architecture",
];

const analystPages = [
  "/analysis",
  "/datasets",
  "/analytics",
];

const adminApis = [
  "/api/admin/users",
  "/api/admin/resources",
];

test.describe("Role-based authorization", () => {
  test("Admin can access management pages and APIs", async ({
    page,
  }) => {
    await loginAs(page, "admin");

    for (const route of adminPages) {
      const response = await page.goto(route);

      expect(response?.status()).toBe(200);

      await expect(page).toHaveURL(
        `${APP_ORIGIN}${route}`,
      );
    }

    for (const route of adminApis) {
      const response = await page.request.get(route);

      expect(response.status()).toBe(200);
    }
  });

  test("Analyst can access workspace but not administration", async ({
    page,
  }) => {
    await loginAs(page, "analyst");

    for (const route of analystPages) {
      const response = await page.goto(route);

      expect(response?.status()).toBe(200);

      await expect(page).toHaveURL(
        `${APP_ORIGIN}${route}`,
      );
    }

    for (const route of adminPages) {
      await page.goto(route);

      await expect(page).toHaveURL(DASHBOARD_URL);
    }

    for (const route of adminApis) {
      const response = await page.request.get(route);

      expect(response.status()).toBe(403);
    }
  });

  test("Viewer cannot access analysis or administration", async ({
    page,
  }) => {
    await loginAs(page, "viewer");

    const documents = await page.goto("/documents");

    expect(documents?.status()).toBe(200);

    await expect(page).toHaveURL(
      `${APP_ORIGIN}/documents`,
    );

    for (const route of [...analystPages, ...adminPages]) {
      await page.goto(route);

      await expect(page).toHaveURL(DASHBOARD_URL);
    }

    for (const route of adminApis) {
      const response = await page.request.get(route);

      expect(response.status()).toBe(403);
    }
  });

  test("Unauthenticated admin API requests are rejected", async ({
    page,
  }) => {
    for (const route of adminApis) {
      const response = await page.request.get(route);

      expect(response.status()).toBe(401);
    }
  });
});
