import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

import {
  ACCOUNTS,
  APP_ORIGIN,
  fixturePassword,
  loginAs,
  requireE2ERuntime,
} from "./helpers/auth";

import type {
  ManagedResource,
  ManagedUser,
  ResourceListResponse,
  UserListResponse,
  GrantListResponse,
} from "../../src/types/admin";

const headers = {
  Origin: APP_ORIGIN,
};

function grantsPath(resource: ManagedResource): string {
  return `/api/admin/resources/${resource.id}/grants`;
}

function grantPath(
  resource: ManagedResource,
  user: ManagedUser,
): string {
  return `${grantsPath(resource)}/${user.id}`;
}

async function getSalesResource(
  page: Page,
): Promise<ManagedResource> {
  const response = await page.request.get(
    "/api/admin/resources?limit=50&offset=0",
  );

  expect(response.status()).toBe(200);

  const body =
    (await response.json()) as ResourceListResponse;

  const resources = body.resources.filter(
    (resource) =>
      resource.resource_type === "sql_table" &&
      resource.name === "public.sales",
  );

  expect(resources).toHaveLength(1);

  return resources[0];
}

async function getAccount(
  page: Page,
  email: string,
): Promise<ManagedUser> {
  const response = await page.request.get(
    "/api/admin/users?limit=50&offset=0",
  );

  expect(response.status()).toBe(200);

  const body =
    (await response.json()) as UserListResponse;

  const users = body.users.filter(
    (user) => user.email === email,
  );

  expect(users).toHaveLength(1);

  return users[0];
}

async function createDisposableUser(
  page: Page,
): Promise<ManagedUser> {
  const email = `resource-e2e-${randomUUID()}@example.com`;

  const response = await page.request.post(
    "/api/admin/users",
    {
      headers,
      data: {
        email,
        password: fixturePassword(),
        role: "viewer",
      },
    },
  );

  expect(response.status()).toBe(201);

  const user =
    (await response.json()) as ManagedUser;

  expect(user.email).toBe(email);
  expect(user.is_active).toBe(true);
  expect(user.role).toBe("viewer");

  return user;
}

async function readGrants(
  page: Page,
  resource: ManagedResource,
): Promise<GrantListResponse> {
  const response = await page.request.get(
    `${grantsPath(resource)}?limit=50&offset=0`,
  );

  expect(response.status()).toBe(200);

  const body =
    (await response.json()) as GrantListResponse;

  expect(body.resource_id).toBe(resource.id);

  return body;
}

async function expectGrant(
  page: Page,
  resource: ManagedResource,
  user: ManagedUser,
  present: boolean,
): Promise<void> {
  const body = await readGrants(page, resource);

  const matches = body.grants.filter(
    (grant) => grant.user_id === user.id,
  );

  expect(matches).toHaveLength(present ? 1 : 0);

  if (present) {
    expect(matches[0].user_email).toBe(user.email);
    expect(matches[0].resource_id).toBe(resource.id);
  }
}

function resourceButton(
  page: Page,
  resource: ManagedResource,
) {
  return page.getByRole("button").filter({
    hasText: resource.id,
  });
}

function accessPanel(page: Page) {
  return page.locator("#access-panel");
}

function candidateSelect(page: Page) {
  return accessPanel(page).locator("select");
}

function grantButton(page: Page) {
  return accessPanel(page).getByRole("button", {
    name: "Grant access",
    exact: true,
  });
}

function revokeButton(
  page: Page,
  user: ManagedUser,
) {
  return accessPanel(page).getByRole("button", {
    name: `Revoke access for ${user.email}`,
    exact: true,
  });
}

async function openResources(
  page: Page,
  resource: ManagedResource,
): Promise<void> {
  await page.goto("/resources");

  await expect(page).toHaveURL(
    `${APP_ORIGIN}/resources`,
  );

  await expect(
    page.getByRole("heading", {
      name: "Control data access.",
    }),
  ).toBeVisible();

  await expect(
    resourceButton(page, resource),
  ).toBeVisible();

  await resourceButton(page, resource).click();

  await expect(
    resourceButton(page, resource),
  ).toHaveAttribute("aria-pressed", "true");

  await expect(
    accessPanel(page).getByRole("heading", {
      name: resource.name,
      exact: true,
    }),
  ).toBeVisible();

  await expect(candidateSelect(page)).toBeEnabled();
}

async function selectCandidate(
  page: Page,
  user: ManagedUser,
): Promise<void> {
  await expect(
    candidateSelect(page).locator("option").filter({
      hasText: user.email,
    }),
  ).toHaveCount(1);

  await candidateSelect(page).selectOption(user.id);

  await expect(grantButton(page)).toBeEnabled();
}

async function grantThroughUI(
  page: Page,
  resource: ManagedResource,
  user: ManagedUser,
): Promise<void> {
  await selectCandidate(page, user);

  page.once("dialog", async (dialog) => {
    await dialog.accept();
  });

  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() ===
          `${APP_ORIGIN}${grantPath(resource, user)}` &&
        response.request().method() === "PUT",
    ),
    grantButton(page).click(),
  ]);

  expect(response.status()).toBe(200);

  await expect(
    revokeButton(page, user),
  ).toBeEnabled();

  await expectGrant(page, resource, user, true);
}

async function revokeThroughUI(
  page: Page,
  resource: ManagedResource,
  user: ManagedUser,
): Promise<void> {
  page.once("dialog", async (dialog) => {
    await dialog.accept();
  });

  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url() ===
          `${APP_ORIGIN}${grantPath(resource, user)}` &&
        response.request().method() === "DELETE",
    ),
    revokeButton(page, user).click(),
  ]);

  expect(response.status()).toBe(200);

  const body = await response.json();

  expect(body.revoked).toBe(true);

  await expect(
    revokeButton(page, user),
  ).toHaveCount(0);

  await expectGrant(page, resource, user, false);
}

test.use({
  trace: "off",
  screenshot: "off",
  video: "off",
});

test.describe("Administration - Resource Management", () => {
  test.beforeEach(async ({ page }) => {
    requireE2ERuntime();
    await loginAs(page, "admin");
  });

  test("RM-01: administrator can view resource directory", async ({
    page,
  }) => {
    const resource = await getSalesResource(page);

    await openResources(page, resource);

    await expect(
      page.getByRole("heading", {
        name: "Resource directory",
      }),
    ).toBeVisible();

    await expect(
      resourceButton(page, resource),
    ).toContainText("SQL table");

    await expect(
      resourceButton(page, resource),
    ).toContainText("public.sales");
  });

  test("RM-02: ownership and existing grants are correct", async ({
    page,
  }) => {
    const resource = await getSalesResource(page);
    const analyst = await getAccount(
      page,
      ACCOUNTS.analyst,
    );

    expect(resource.owner_email).toBe(ACCOUNTS.admin);

    await openResources(page, resource);

    await expect(
      accessPanel(page).getByText(
        `Owner: ${ACCOUNTS.admin}`,
        { exact: true },
      ),
    ).toBeVisible();

    await expect(
      revokeButton(page, analyst),
    ).toBeVisible();

    await expectGrant(page, resource, analyst, true);
  });

  test("RM-03: ineligible accounts are excluded", async ({
    page,
  }) => {
    const resource = await getSalesResource(page);

    const owner = await getAccount(
      page,
      ACCOUNTS.admin,
    );

    const analyst = await getAccount(
      page,
      ACCOUNTS.analyst,
    );

    const inactive = await getAccount(
      page,
      ACCOUNTS.inactive,
    );

    const viewer = await getAccount(
      page,
      ACCOUNTS.viewer,
    );

    await openResources(page, resource);

    await expect(
      candidateSelect(page).locator(
        `option[value="${viewer.id}"]`,
      ),
    ).toHaveCount(1);

    for (const user of [owner, analyst, inactive]) {
      await expect(
        candidateSelect(page).locator(
          `option[value="${user.id}"]`,
        ),
      ).toHaveCount(0);
    }
  });

  test("RM-04: grant confirmation can be cancelled", async ({
    page,
  }) => {
    const resource = await getSalesResource(page);
    const user = await createDisposableUser(page);

    await openResources(page, resource);
    await selectCandidate(page, user);

    let writes = 0;

    page.on("request", (request) => {
      if (
        request.url() ===
          `${APP_ORIGIN}${grantPath(resource, user)}` &&
        request.method() === "PUT"
      ) {
        writes += 1;
      }
    });

    let confirmation = "";

    page.once("dialog", async (dialog) => {
      confirmation = dialog.message();
      await dialog.dismiss();
    });

    await grantButton(page).click();

    expect(confirmation).toBe(
      `Grant ${user.email} access to ${resource.name} (${resource.id})?`,
    );

    await openResources(page, resource);

    expect(writes).toBe(0);

    await expectGrant(page, resource, user, false);
  });

  test("RM-05: grant access persists after reload", async ({
    page,
  }) => {
    const resource = await getSalesResource(page);
    const user = await createDisposableUser(page);

    await expectGrant(page, resource, user, false);

    try {
      await openResources(page, resource);

      await grantThroughUI(page, resource, user);

      await openResources(page, resource);

      await expect(
        revokeButton(page, user),
      ).toBeVisible();

      await expect(
        candidateSelect(page).locator(
          `option[value="${user.id}"]`,
        ),
      ).toHaveCount(0);

      await expectGrant(page, resource, user, true);
    } finally {
      const response = await page.request.delete(
        grantPath(resource, user),
        { headers },
      );

      expect(response.status()).toBe(200);
    }
  });

  test("RM-06: revoke access persists after reload", async ({
    page,
  }) => {
    const resource = await getSalesResource(page);
    const user = await createDisposableUser(page);

    const setup = await page.request.put(
      grantPath(resource, user),
      { headers },
    );

    expect(setup.status()).toBe(200);

    try {
      await openResources(page, resource);

      await revokeThroughUI(page, resource, user);

      await openResources(page, resource);

      await expect(
        revokeButton(page, user),
      ).toHaveCount(0);

      await expect(
        candidateSelect(page).locator(
          `option[value="${user.id}"]`,
        ),
      ).toHaveCount(1);

      await expectGrant(page, resource, user, false);
    } finally {
      const response = await page.request.delete(
        grantPath(resource, user),
        { headers },
      );

      expect(response.status()).toBe(200);
    }
  });

  test("RM-07: repeated grant creates no duplicate record", async ({
    page,
  }) => {
    const resource = await getSalesResource(page);
    const user = await createDisposableUser(page);

    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await page.request.put(
          grantPath(resource, user),
          { headers },
        );

        expect(response.status()).toBe(200);

        await expectGrant(
          page,
          resource,
          user,
          true,
        );
      }
    } finally {
      const response = await page.request.delete(
        grantPath(resource, user),
        { headers },
      );

      expect(response.status()).toBe(200);
    }
  });

  test("RM-08: inactive account grant is rejected", async ({
    page,
  }) => {
    const resource = await getSalesResource(page);
    const user = await getAccount(
      page,
      ACCOUNTS.inactive,
    );

    expect(user.is_active).toBe(false);

    const response = await page.request.put(
      grantPath(resource, user),
      { headers },
    );

    expect(response.status()).toBe(409);

    await expectGrant(page, resource, user, false);
  });

  test("RM-09: unauthorized grant and revoke are rejected", async ({
    page,
    browser,
  }) => {
    const resource = await getSalesResource(page);

    const user = await getAccount(
      page,
      ACCOUNTS.viewer,
    );

    const analyst = await getAccount(
      page,
      ACCOUNTS.analyst,
    );

    for (const role of ["analyst", "viewer"] as const) {
      const context = await browser.newContext({
        baseURL: APP_ORIGIN,
      });

      try {
        const restrictedPage = await context.newPage();

        await loginAs(restrictedPage, role);

        const grant = await restrictedPage.request.put(
          grantPath(resource, user),
          { headers },
        );

        expect(grant.status()).toBe(403);

        const revoke = await restrictedPage.request.delete(
          grantPath(resource, analyst),
          { headers },
        );

        expect(revoke.status()).toBe(403);
      } finally {
        await context.close();
      }
    }

    const anonymous = await browser.newContext({
      baseURL: APP_ORIGIN,
    });

    try {
      const anonymousPage = await anonymous.newPage();

      const grant = await anonymousPage.request.put(
        grantPath(resource, user),
        { headers },
      );

      expect(grant.status()).toBe(401);

      const revoke = await anonymousPage.request.delete(
        grantPath(resource, analyst),
        { headers },
      );

      expect(revoke.status()).toBe(401);
    } finally {
      await anonymous.close();
    }

    await expectGrant(page, resource, user, false);
    await expectGrant(page, resource, analyst, true);
  });

  test("RM-10: revoking absent grant is idempotent", async ({
    page,
  }) => {
    const resource = await getSalesResource(page);
    const user = await createDisposableUser(page);

    await expectGrant(page, resource, user, false);

    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await page.request.delete(
        grantPath(resource, user),
        { headers },
      );

      expect(response.status()).toBe(200);

      const body = await response.json();

      expect(body.resource_id).toBe(resource.id);
      expect(body.user_id).toBe(user.id);
      expect(body.revoked).toBe(false);
    }

    await expectGrant(page, resource, user, false);
  });
});