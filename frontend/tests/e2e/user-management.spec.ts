import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

import {
  ACCOUNTS,
  APP_ORIGIN,
  DASHBOARD_URL,
  fixturePassword,
  loginAs,
  openLogin,
  requireE2ERuntime,
  submitLogin,
  assertNoSession,
} from "./helpers/auth";

interface ManagedUser {
  id: string;
  email: string;
  role: "admin" | "analyst" | "viewer";
  is_active: boolean;
}

function uniqueEmail(): string {
  return `e2e-${randomUUID()}@example.com`;
}

function directory(page: Page) {
  return page.getByRole("table", {
    name: "Team directory",
  });
}

function accountRow(page: Page, email: string) {
  return directory(page)
    .getByRole("row")
    .filter({ hasText: email });
}

function roleControl(page: Page, email: string) {
  return page.getByLabel(`Role for ${email}`, {
    exact: true,
  });
}

async function openUsers(page: Page): Promise<void> {
  await page.goto("/users");

  await expect(page).toHaveURL(`${APP_ORIGIN}/users`);

  await expect(
    page.getByRole("heading", {
      name: "Manage your team.",
    }),
  ).toBeVisible();

  await expect(directory(page)).toBeVisible();
}

async function createAccount(
  page: Page,
  email: string,
): Promise<ManagedUser> {
  const response = await page.request.post(
    "/api/admin/users",
    {
      headers: {
        Origin: APP_ORIGIN,
      },
      data: {
        email,
        password: fixturePassword(),
        role: "viewer",
      },
    },
  );

  expect(response.status()).toBe(201);

  const user = (await response.json()) as ManagedUser;

  expect(user.email).toBe(email);
  expect(user.role).toBe("viewer");
  expect(user.is_active).toBe(true);

  return user;
}

async function fillAccountForm(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  await page.getByLabel("Email address", {
    exact: true,
  }).fill(email);

  try {
    await page.getByLabel("Password", {
      exact: true,
    }).fill(password);
  } catch {
    throw new Error("Unable to populate account password.");
  }

  await page
    .locator('form select[name="role"]')
    .selectOption("viewer");
}

async function confirmCreation(
  page: Page,
): Promise<number> {
  page.once("dialog", async (dialog) => {
    await dialog.accept();
  });

  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() === `${APP_ORIGIN}/api/admin/users` &&
        response.request().method() === "POST",
    ),
    page.getByRole("button", {
      name: "Create user",
      exact: true,
    }).click(),
  ]);

  return response.status();
}

async function changeRole(
  page: Page,
  user: ManagedUser,
  role: ManagedUser["role"],
): Promise<void> {
  page.once("dialog", async (dialog) => {
    await dialog.accept();
  });

  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() ===
          `${APP_ORIGIN}/api/admin/users/${user.id}` &&
        response.request().method() === "PATCH",
    ),
    roleControl(page, user.email).selectOption(role),
  ]);

  expect(response.status()).toBe(200);

  await expect(
    roleControl(page, user.email),
  ).toHaveValue(role);

  await expect(
    roleControl(page, user.email),
  ).toBeEnabled();
}

async function changeStatus(
  page: Page,
  user: ManagedUser,
  active: boolean,
): Promise<void> {
  const action = active ? "Activate" : "Deactivate";
  const nextAction = active ? "Deactivate" : "Activate";

  page.once("dialog", async (dialog) => {
    await dialog.accept();
  });

  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() ===
          `${APP_ORIGIN}/api/admin/users/${user.id}` &&
        response.request().method() === "PATCH",
    ),
    page.getByRole("button", {
      name: `${action} ${user.email}`,
      exact: true,
    }).click(),
  ]);

  expect(response.status()).toBe(200);

  await expect(
    page.getByRole("button", {
      name: `${nextAction} ${user.email}`,
      exact: true,
    }),
  ).toBeEnabled();

  await expect(
    accountRow(page, user.email).getByText(
      active ? "Active" : "Inactive",
      { exact: true },
    ),
  ).toBeVisible();
}

test.use({
  trace: "off",
  screenshot: "off",
  video: "off",
});

test.describe("Administration - User Management", () => {
  test.beforeEach(async ({ page }) => {
    requireE2ERuntime();
    await loginAs(page, "admin");
    await openUsers(page);
  });

  test("UM-01: administrator can view team directory", async ({
    page,
  }) => {
    for (const email of Object.values(ACCOUNTS)) {
      await expect(accountRow(page, email)).toBeVisible();
    }

    await expect(
      roleControl(page, ACCOUNTS.admin),
    ).toHaveValue("admin");

    await expect(
      roleControl(page, ACCOUNTS.analyst),
    ).toHaveValue("analyst");

    await expect(
      roleControl(page, ACCOUNTS.viewer),
    ).toHaveValue("viewer");

    await expect(
      accountRow(page, ACCOUNTS.inactive)
        .getByText("Inactive", { exact: true }),
    ).toBeVisible();
  });

  test("UM-02: administrator account controls are protected", async ({
    page,
  }) => {
    await expect(
      roleControl(page, ACCOUNTS.admin),
    ).toBeDisabled();

    await expect(
      page.getByRole("button", {
        name: `Deactivate ${ACCOUNTS.admin}`,
        exact: true,
      }),
    ).toBeDisabled();
  });

  test("UM-03: invalid account creation is rejected", async ({
    page,
  }) => {
    const email = uniqueEmail();
    let writes = 0;

    page.on("request", (request) => {
      if (
        request.url() === `${APP_ORIGIN}/api/admin/users` &&
        request.method() === "POST"
      ) {
        writes += 1;
      }
    });

    await fillAccountForm(page, email, "short");

    await page.getByRole("button", {
      name: "Create user",
      exact: true,
    }).click();

    await expect(
      page.getByRole("alert").filter({
        hasText: "Enter a valid email, password and role.",
      }),
    ).toBeVisible();

    expect(writes).toBe(0);
    await expect(accountRow(page, email)).toHaveCount(0);
  });

  test("UM-04: account creation confirmation can be cancelled", async ({
    page,
  }) => {
    const email = uniqueEmail();
    let writes = 0;

    page.on("request", (request) => {
      if (
        request.url() === `${APP_ORIGIN}/api/admin/users` &&
        request.method() === "POST"
      ) {
        writes += 1;
      }
    });

    await fillAccountForm(
      page,
      email,
      fixturePassword(),
    );

    let confirmation = "";

    page.once("dialog", async (dialog) => {
      confirmation = dialog.message();
      await dialog.dismiss();
    });

    await page.getByRole("button", {
      name: "Create user",
      exact: true,
    }).click();

    expect(confirmation).toBe(
      `Create ${email} as viewer?`,
    );

    await page.reload();
    await expect(directory(page)).toBeVisible();

    expect(writes).toBe(0);
    await expect(accountRow(page, email)).toHaveCount(0);
  });

  test("UM-05: valid account creation normalizes email", async ({
    page,
  }) => {
    const email = uniqueEmail();

    await fillAccountForm(
      page,
      email.toUpperCase(),
      fixturePassword(),
    );

    expect(await confirmCreation(page)).toBe(201);

    await expect(
      page.getByText(
        `Account created for ${email}.`,
        { exact: true },
      ),
    ).toBeVisible();

    await expect(accountRow(page, email)).toBeVisible();

    await expect(
      roleControl(page, email),
    ).toHaveValue("viewer");

    const cleared = await page.getByLabel(
      "Password",
      { exact: true },
    ).inputValue();

    expect(cleared.length === 0).toBe(true);

    await page.reload();

    await expect(accountRow(page, email)).toBeVisible();
  });

  test("UM-06: duplicate account creation is rejected", async ({
    page,
  }) => {
    await fillAccountForm(
      page,
      ACCOUNTS.viewer,
      fixturePassword(),
    );

    expect(await confirmCreation(page)).toBe(409);

    await expect(
      page.getByRole("alert").filter({
        hasText: "Change rejected.",
      }),
    ).toBeVisible();

    await expect(
      accountRow(page, ACCOUNTS.viewer),
    ).toHaveCount(1);
  });

  test("UM-07: account role modification persists", async ({
    page,
  }) => {
    const user = await createAccount(
      page,
      uniqueEmail(),
    );

    await openUsers(page);

    await changeRole(page, user, "analyst");

    await page.reload();

    await expect(
      roleControl(page, user.email),
    ).toHaveValue("analyst");

    await changeRole(page, user, "viewer");

    await page.reload();

    await expect(
      roleControl(page, user.email),
    ).toHaveValue("viewer");
  });

  test("UM-08: deactivated account cannot sign in", async ({
    page,
    browser,
  }) => {
    const user = await createAccount(
      page,
      uniqueEmail(),
    );

    await openUsers(page);
    await changeStatus(page, user, false);

    const context = await browser.newContext({
      baseURL: APP_ORIGIN,
    });

    try {
      const loginPage = await context.newPage();

      await openLogin(loginPage);

      const status = await submitLogin(
        loginPage,
        user.email,
        fixturePassword(),
      );

      expect([401, 403]).toContain(status);

      await assertNoSession(loginPage);
    } finally {
      await context.close();
    }
  });

  test("UM-09: reactivated account can sign in", async ({
    page,
    browser,
  }) => {
    const user = await createAccount(
      page,
      uniqueEmail(),
    );

    await openUsers(page);

    await changeStatus(page, user, false);
    await changeStatus(page, user, true);

    const context = await browser.newContext({
      baseURL: APP_ORIGIN,
    });

    try {
      const loginPage = await context.newPage();

      await openLogin(loginPage);

      expect(
        await submitLogin(
          loginPage,
          user.email,
          fixturePassword(),
        ),
      ).toBe(200);

      await expect(loginPage).toHaveURL(DASHBOARD_URL);

      const response = await loginPage.request.get(
        "/api/auth/me",
      );

      expect(response.status()).toBe(200);

      const body = await response.json();

      expect(body.user.email).toBe(user.email);
      expect(body.user.role).toBe("viewer");
      expect(body.user.is_active).toBe(true);
    } finally {
      await context.close();
    }
  });

  test("UM-10: direct BFF self-demotion and deactivation are rejected", async ({
    page,
  }) => {
    const identity = await page.request.get(
      "/api/auth/me",
    );

    expect(identity.status()).toBe(200);

    const body = await identity.json();
    const id = body.user.id;

    expect(body.user.role).toBe("admin");

    for (const update of [
      { role: "viewer" },
      { is_active: false },
    ]) {
      const response = await page.request.patch(
        `/api/admin/users/${id}`,
        {
          headers: {
            Origin: APP_ORIGIN,
          },
          data: update,
        },
      );

      expect(response.status()).toBe(409);
    }

    const current = await page.request.get(
      "/api/auth/me",
    );

    expect(current.status()).toBe(200);

    const currentBody = await current.json();

    expect(currentBody.user.role).toBe("admin");
    expect(currentBody.user.is_active).toBe(true);
  });
});