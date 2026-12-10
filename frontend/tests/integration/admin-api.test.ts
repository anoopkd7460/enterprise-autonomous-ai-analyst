import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("@/lib/server/session", () => ({
  getSessionToken: vi.fn(),
  clearSession: vi.fn(),
}));

vi.mock("@/lib/server/auth-service", () => ({
  fetchCurrentUser: vi.fn(),
}));

vi.mock(
  "@/lib/server/backend-client",
  async (importOriginal) => ({
    ...await importOriginal<
      typeof import("@/lib/server/backend-client")
    >(),
    backendRequest: vi.fn(),
  }),
);

vi.mock(
  "@/services/api-client",
  async (importOriginal) => ({
    ...await importOriginal<
      typeof import("@/services/api-client")
    >(),
    apiRequest: vi.fn(),
  }),
);

import {
  GET as getUsers,
  POST as postUser,
} from "@/app/api/admin/users/route";

import {
  PATCH as patchUser,
} from "@/app/api/admin/users/[userId]/route";

import {
  GET as getResources,
} from "@/app/api/admin/resources/route";

import {
  GET as getGrants,
} from "@/app/api/admin/resources/[resourceId]/grants/route";

import {
  PUT as putGrant,
  DELETE as deleteGrant,
} from "@/app/api/admin/resources/[resourceId]/grants/[userId]/route";

import {
  getSessionToken,
} from "@/lib/server/session";

import {
  fetchCurrentUser,
} from "@/lib/server/auth-service";

import {
  backendRequest,
} from "@/lib/server/backend-client";

import {
  apiRequest,
} from "@/services/api-client";

import {
  isCreateUserInput,
  isUpdateUserInput,
} from "@/lib/admin-validation";

import {
  listManagedUsers,
  createManagedUser,
  updateManagedUser,
  listManagedResources,
  listManagedGrants,
  grantManagedResourceAccess,
  revokeManagedResourceAccess,
} from "@/services/admin-service";

import type { UserRole } from "@/types/auth";

const origin = "http://localhost:3000";

const adminId = "00000000-0000-4000-8000-000000000001";
const userId = "00000000-0000-4000-8000-000000000002";
const resourceId = "00000000-0000-4000-8000-000000000003";

const user = {
  id: userId,
  email: "viewer@example.invalid",
  role: "viewer",
  is_active: true,
  created_at: "2026-01-01T00:00:00Z",
};

const resource = {
  id: resourceId,
  resource_type: "sql_table",
  name: "public.sales",
  owner_id: adminId,
  owner_email: "admin@example.invalid",
  grant_count: 1,
};

const grant = {
  resource_id: resourceId,
  user_id: userId,
  user_email: user.email,
  user_role: "viewer",
  user_is_active: true,
};

const revoke = {
  resource_id: resourceId,
  user_id: userId,
  revoked: true,
};

const pagination = {
  limit: 20,
  offset: 0,
  has_more: false,
};

const users = {
  users: [user],
  ...pagination,
};

const resources = {
  resources: [resource],
  ...pagination,
};

const grants = {
  resource_id: resourceId,
  grants: [grant],
  ...pagination,
};

const newAccount = {
  email: user.email,
  password: "ExamplePassword123!",
  role: "viewer" as const,
};

function setRole(role: UserRole) {
  vi.mocked(fetchCurrentUser).mockResolvedValue({
    id: adminId,
    email: "admin@example.invalid",
    role,
    is_active: true,
  });
}

function backend(value: unknown, status = 200) {
  vi.mocked(backendRequest).mockResolvedValueOnce(
    Response.json(value, { status }),
  );
}

function request(
  method = "GET",
  body?: unknown,
  suffix = "",
  requestOrigin = origin,
) {
  return new Request(
    `${origin}/api/admin/test${suffix}`,
    {
      method,
      headers: {
        Origin: requestOrigin,
        "Content-Type": "application/json",
      },
      ...(body !== undefined
        ? { body: JSON.stringify(body) }
        : {}),
    },
  );
}

const userContext = {
  params: Promise.resolve({ userId }),
};

const resourceContext = {
  params: Promise.resolve({ resourceId }),
};

const grantContext = {
  params: Promise.resolve({ resourceId, userId }),
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_ORIGIN", origin);

  vi.mocked(getSessionToken).mockResolvedValue(
    "test-session-token",
  );

  setRole("admin");
});

describe("Admin request validation", () => {
  it("accepts valid account creation", () => {
    expect(isCreateUserInput(newAccount)).toBe(true);
  });

  it.each([
    { ...newAccount, password: "short" },
    { ...newAccount, email: "invalid" },
    { ...newAccount, role: "superadmin" },
    { ...newAccount, password_hash: "injected" },
  ])("rejects invalid account creation", (input) => {
    expect(isCreateUserInput(input)).toBe(false);
  });

  it.each([
    {},
    { role: null },
    { is_active: "false" },
    { role: "superadmin" },
    { password_hash: "injected" },
  ])("rejects invalid account changes", (input) => {
    expect(isUpdateUserInput(input)).toBe(false);
  });
});

describe("Administration BFF routes", () => {
  it("lists users without unexpected fields", async () => {
    backend({
      ...users,
      users: [{
        ...user,
        password_hash: "private-value",
      }],
    });

    const response = await getUsers(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(users);
    expect(response.headers.get("Cache-Control"))
      .toContain("no-store");
  });

  it("creates a user", async () => {
    backend(user, 201);

    const response = await postUser(
      request("POST", newAccount),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(user);

    expect(backendRequest).toHaveBeenCalledWith(
      "/api/v1/admin/users",
      expect.objectContaining({
        method: "POST",
        token: "test-session-token",
      }),
    );
  });

  it("preserves conflict status without leaking backend details", async () => {
    backend({ detail: "private diagnostic" }, 409);

    const response = await postUser(
      request("POST", newAccount),
    );

    expect(response.status).toBe(409);
    expect(await response.text())
      .not.toContain("private diagnostic");
  });

  it("updates account status", async () => {
    backend({ ...user, is_active: false });

    const response = await patchUser(
      request("PATCH", { is_active: false }),
      userContext,
    );

    expect(response.status).toBe(200);
    expect((await response.json()).is_active).toBe(false);
  });

  it("blocks self-demotion", async () => {
    const response = await patchUser(
      request("PATCH", { role: "viewer" }),
      {
        params: Promise.resolve({ userId: adminId }),
      },
    );

    expect(response.status).toBe(409);
    expect(backendRequest).not.toHaveBeenCalled();
  });

  it("lists registered resources", async () => {
    backend(resources);

    const response = await getResources(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(resources);
  });

  it("lists grants for the selected resource", async () => {
    backend(grants);

    const response = await getGrants(
      request(),
      resourceContext,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(grants);
  });

  it("grants resource access through PUT", async () => {
    backend(grant);

    const response = await putGrant(
      request("PUT"),
      grantContext,
    );

    expect(response.status).toBe(200);

    expect(backendRequest).toHaveBeenCalledWith(
      `/api/v1/admin/resources/${resourceId}/grants/${userId}`,
      expect.objectContaining({
        method: "PUT",
      }),
    );
  });

  it("revokes resource access", async () => {
    backend(revoke);

    const response = await deleteGrant(
      request("DELETE"),
      grantContext,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(revoke);
  });

  it.each(["analyst", "viewer"] as const)(
    "denies all management operations for %s",
    async (role) => {
      setRole(role);

      const responses = [
        await getUsers(request()),
        await postUser(request("POST", newAccount)),
        await patchUser(
          request("PATCH", { role: "admin" }),
          userContext,
        ),
        await getResources(request()),
        await getGrants(request(), resourceContext),
        await putGrant(request("PUT"), grantContext),
        await deleteGrant(request("DELETE"), grantContext),
      ];

      expect(
        responses.every((response) => response.status === 403),
      ).toBe(true);

      expect(backendRequest).not.toHaveBeenCalled();
    },
  );

  it("requires authentication", async () => {
    vi.mocked(getSessionToken).mockResolvedValue(null);

    expect((await getUsers(request())).status).toBe(401);
    expect(backendRequest).not.toHaveBeenCalled();
  });

  it("rejects untrusted origins", async () => {
    const response = await postUser(
      request(
        "POST",
        newAccount,
        "",
        "https://untrusted.example",
      ),
    );

    expect(response.status).toBe(403);
  });

  it("rejects oversized request bodies", async () => {
    const response = await postUser(
      request("POST", {
        ...newAccount,
        password: "x".repeat(20_000),
      }),
    );

    expect(response.status).toBe(413);
    expect(backendRequest).not.toHaveBeenCalled();
  });

  it("rejects invalid pagination", async () => {
    expect(
      (await getUsers(request("GET", undefined, "?limit=51"))).status,
    ).toBe(400);
  });

  it("rejects invalid record identifiers", async () => {
    const response = await getGrants(
      request(),
      {
        params: Promise.resolve({
          resourceId: "../users",
        }),
      },
    );

    expect(response.status).toBe(400);
    expect(backendRequest).not.toHaveBeenCalled();
  });

  it("rejects mismatched grant responses", async () => {
    backend({
      ...grant,
      user_id: adminId,
    });

    expect(
      (await putGrant(request("PUT"), grantContext)).status,
    ).toBe(502);
  });

  it("rejects malformed backend responses", async () => {
    backend({ users: [] });

    expect((await getUsers(request())).status).toBe(502);
  });
});

describe("Browser administration services", () => {
  it("lists users", async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce(users);

    expect(await listManagedUsers()).toEqual(users);
  });

  it("creates accounts through same-origin API", async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce(user);

    expect(
      await createManagedUser(newAccount),
    ).toEqual(user);
  });

  it("updates accounts", async () => {
    const updated = {
      ...user,
      role: "analyst",
    };

    vi.mocked(apiRequest).mockResolvedValueOnce(updated);

    expect(
      await updateManagedUser(userId, {
        role: "analyst",
      }),
    ).toEqual(updated);
  });

  it("lists resources and grants", async () => {
    vi.mocked(apiRequest)
      .mockResolvedValueOnce(resources)
      .mockResolvedValueOnce(grants);

    expect(await listManagedResources()).toEqual(resources);

    expect(
      await listManagedGrants(resourceId),
    ).toEqual(grants);
  });

  it("grants and revokes resource access", async () => {
    vi.mocked(apiRequest)
      .mockResolvedValueOnce(grant)
      .mockResolvedValueOnce(revoke);

    expect(
      await grantManagedResourceAccess(resourceId, userId),
    ).toEqual(grant);

    expect(
      await revokeManagedResourceAccess(resourceId, userId),
    ).toEqual(revoke);
  });

  it("rejects mismatched user updates", async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      ...user,
      id: adminId,
    });

    await expect(
      updateManagedUser(userId, { role: "viewer" }),
    ).rejects.toMatchObject({ status: 502 });
  });
});
