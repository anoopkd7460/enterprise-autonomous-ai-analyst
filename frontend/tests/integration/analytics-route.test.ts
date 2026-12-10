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

import { POST } from "@/app/api/analytics/route";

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
  MAX_UPLOAD_REQUEST_BYTES,
} from "@/lib/upload-validation";

import type { UserRole } from "@/types/auth";

const origin = "http://localhost:3000";

const configuration = {
  operation: "group_by",
  group_column: "region",
  metric_column: "revenue",
};

const result = {
  operation: "group_by",
  filename: "sales.csv",
  title: "Revenue by Region",
  total_rows: 1,
  analyzed_rows: 1,
  excluded_rows: 0,
  visualization: {
    kind: "bar",
    title: "Revenue by Region",
    x_axis_label: "Region",
    y_axis_label: "Revenue",
    series_name: "Revenue",
    observations: [
      { label: "North", value: 100 },
    ],
  },
  statistics: null,
  correlation: null,
  warnings: [],
};

function setRole(role: UserRole, active = true) {
  vi.mocked(fetchCurrentUser).mockResolvedValue({
    id: "test-user",
    email: `${role}@example.invalid`,
    role,
    is_active: active,
  });
}

function makeForm() {
  const form = new FormData();

  form.set(
    "file",
    new File(
      ["region,revenue\nNorth,100"],
      "sales.csv",
    ),
  );

  form.set(
    "configuration",
    JSON.stringify(configuration),
  );

  return form;
}

function makeRequest(
  form = makeForm(),
  requestOrigin = origin,
) {
  return new Request(
    `${origin}/api/analytics`,
    {
      method: "POST",
      headers: { Origin: requestOrigin },
      body: form,
    },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_ORIGIN", origin);

  vi.mocked(getSessionToken).mockResolvedValue(
    "test-session-token",
  );

  setRole("analyst");

  vi.mocked(backendRequest).mockReset();

  vi.mocked(backendRequest).mockImplementation(
    async () => Response.json(result),
  );
});

describe("Analytics API route", () => {
  it.each(["admin", "analyst"] as const)(
    "allows active %s users",
    async (role) => {
      setRole(role);

      const response = await POST(makeRequest());

      expect(response.status).toBe(200);

      expect(await response.json()).toEqual(result);

      expect(response.headers.get("Cache-Control"))
        .toContain("no-store");

      expect(backendRequest).toHaveBeenCalledWith(
        "/api/v1/analytics/execute",
        expect.objectContaining({
          method: "POST",
          token: "test-session-token",
          body: expect.any(FormData),
        }),
      );
    },
  );

  it("rejects viewer access", async () => {
    setRole("viewer");

    expect((await POST(makeRequest())).status)
      .toBe(403);

    expect(backendRequest).not.toHaveBeenCalled();
  });

  it("rejects inactive users", async () => {
    setRole("analyst", false);

    expect((await POST(makeRequest())).status)
      .toBe(403);

    expect(backendRequest).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated requests", async () => {
    vi.mocked(getSessionToken).mockResolvedValue(null);

    expect((await POST(makeRequest())).status)
      .toBe(401);

    expect(backendRequest).not.toHaveBeenCalled();
  });

  it("rejects untrusted request origins", async () => {
    const response = await POST(
      makeRequest(
        makeForm(),
        "https://untrusted.example",
      ),
    );

    expect(response.status).toBe(403);

    expect(backendRequest).not.toHaveBeenCalled();
  });

  it("rejects oversized multipart requests", async () => {
    const request = makeRequest();

    request.headers.set(
      "Content-Length",
      String(MAX_UPLOAD_REQUEST_BYTES + 1),
    );

    expect((await POST(request)).status).toBe(413);
  });

  it("rejects invalid configuration", async () => {
    const form = makeForm();

    form.set(
      "configuration",
      JSON.stringify({
        operation: "execute_python",
      }),
    );

    expect((await POST(makeRequest(form))).status)
      .toBe(422);

    expect(backendRequest).not.toHaveBeenCalled();
  });

  it("rejects duplicate configuration fields", async () => {
    const form = makeForm();

    form.append(
      "configuration",
      JSON.stringify(configuration),
    );

    expect((await POST(makeRequest(form))).status)
      .toBe(400);
  });

  it("rejects unexpected request fields", async () => {
    const form = makeForm();

    form.set("role", "admin");

    expect((await POST(makeRequest(form))).status)
      .toBe(400);
  });

  it("rejects malformed backend responses", async () => {
    vi.mocked(backendRequest).mockResolvedValueOnce(
      Response.json({ invalid: true }),
    );

    expect((await POST(makeRequest())).status)
      .toBe(502);
  });

  it("rejects responses belonging to another filename", async () => {
    vi.mocked(backendRequest).mockResolvedValueOnce(
      Response.json({
        ...result,
        filename: "another.csv",
      }),
    );

    expect((await POST(makeRequest())).status)
      .toBe(502);
  });

  it("removes unexpected backend metadata", async () => {
    vi.mocked(backendRequest).mockResolvedValueOnce(
      Response.json({
        ...result,
        access_token: "private-token",
      }),
    );

    const response = await POST(makeRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(result);
  });
});
