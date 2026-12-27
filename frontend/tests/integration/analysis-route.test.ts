import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));

vi.mock(
  "@/lib/server/session",
  () => ({
    getSessionToken: vi.fn(),
    clearSession: vi.fn(),
  }),
);

vi.mock(
  "@/lib/server/auth-service",
  () => ({
    fetchCurrentUser: vi.fn(),
  }),
);

vi.mock(
  "@/lib/server/analysis-service",
  () => ({
    executeAnalysis: vi.fn(),
  }),
);

import {
  POST,
} from "@/app/api/analysis/route";

import {
  getSessionToken,
  clearSession,
} from "@/lib/server/session";

import {
  fetchCurrentUser,
} from "@/lib/server/auth-service";

import {
  executeAnalysis,
} from "@/lib/server/analysis-service";

import {
  BackendError,
} from "@/lib/server/backend-client";

import {
  MAX_ANALYSIS_REQUEST_BYTES,
} from "@/lib/analysis-validation";

import type {
  UserRole,
} from "@/types/auth";

const origin = "http://localhost:3000";

function setRole(role: UserRole) {
  vi.mocked(fetchCurrentUser)
    .mockResolvedValue({
      id: "test-user",
      email: `${role}@example.invalid`,
      is_active: true,
      role,
    });
}

function makeForm(
  question = "Analyze business revenue",
) {
  const form = new FormData();
  form.set("question", question);
  return form;
}

function makeRequest(
  form = makeForm(),
  requestOrigin = origin,
) {
  return new Request(
    `${origin}/api/analysis`,
    {
      method: "POST",
      headers: {
        Origin: requestOrigin,
      },
      body: form,
    },
  );
}

beforeEach(() => {
  vi.clearAllMocks();

  vi.stubEnv("APP_ORIGIN", origin);

  vi.mocked(getSessionToken)
    .mockResolvedValue("test-session-token");

  setRole("analyst");

  vi.mocked(executeAnalysis)
    .mockResolvedValue({
      question: "Analyze business revenue",
      answer: "Revenue increased.",
      chart: null,
      dataset_metadata: null,
    });
});

describe("analysis API authorization", () => {
  it("rejects untrusted origins", async () => {
    const response = await POST(
      makeRequest(
        makeForm(),
        "https://untrusted.example",
      ),
    );

    expect(response.status).toBe(403);

    expect(
      getSessionToken,
    ).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated requests", async () => {
    vi.mocked(getSessionToken)
      .mockResolvedValue(null);

    const response = await POST(
      makeRequest(),
    );

    expect(response.status).toBe(401);

    expect(
      executeAnalysis,
    ).not.toHaveBeenCalled();
  });

  it("rejects viewer analysis requests", async () => {
    setRole("viewer");

    const response = await POST(
      makeRequest(),
    );

    expect(response.status).toBe(403);

    expect(
      executeAnalysis,
    ).not.toHaveBeenCalled();
  });

  it.each(["admin", "analyst"] as const)(
    "allows authorized %s requests",
    async (role) => {
      setRole(role);

      const response = await POST(
        makeRequest(),
      );

      expect(response.status).toBe(200);

      expect(
        executeAnalysis,
      ).toHaveBeenCalledOnce();
    },
  );

  it("clears invalid sessions", async () => {
    vi.mocked(fetchCurrentUser)
      .mockRejectedValueOnce(
        new BackendError(
          401,
          "Invalid session.",
        ),
      );

    const response = await POST(
      makeRequest(),
    );

    expect(response.status).toBe(401);

    expect(
      clearSession,
    ).toHaveBeenCalledOnce();

    expect(
      executeAnalysis,
    ).not.toHaveBeenCalled();
  });
});

describe("analysis API validation", () => {
  it("rejects short questions", async () => {
    const response = await POST(
      makeRequest(makeForm("a")),
    );

    expect(response.status).toBe(400);

    expect(
      executeAnalysis,
    ).not.toHaveBeenCalled();
  });

  it("rejects duplicate question fields", async () => {
    const form = makeForm();

    form.append(
      "question",
      "Another question",
    );

    const response = await POST(
      makeRequest(form),
    );

    expect(response.status).toBe(400);
  });

  it("rejects unexpected request fields", async () => {
    const form = makeForm();

    form.set("role", "admin");

    const response = await POST(
      makeRequest(form),
    );

    expect(response.status).toBe(400);
  });

  it("rejects unsupported content types", async () => {
    const request = new Request(
      `${origin}/api/analysis`,
      {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: "Analyze revenue",
        }),
      },
    );

    const response = await POST(request);

    expect(response.status).toBe(415);
  });

  it("rejects oversized declared uploads", async () => {
    const request = makeRequest();

    request.headers.set(
      "Content-Length",
      String(MAX_ANALYSIS_REQUEST_BYTES + 1),
    );

    const response = await POST(request);

    expect(response.status).toBe(413);

    expect(
      executeAnalysis,
    ).not.toHaveBeenCalled();
  });

  it("accepts a valid CSV attachment", async () => {
    const form = makeForm();

    form.set(
      "file",
      new File(
        ["region,revenue\nNorth,100"],
        "sales.csv",
      ),
    );

    const response = await POST(
      makeRequest(form),
    );

    expect(response.status).toBe(200);

    const forwarded =
      vi.mocked(executeAnalysis)
        .mock.calls[0][1];

    const file = forwarded.get("file");

    expect(file).toBeInstanceOf(File);

    expect((file as File).name)
      .toBe("sales.csv");
  });

  it("rejects unsupported attachments", async () => {
    const form = makeForm();

    form.set(
      "file",
      new File(["data"], "test.exe"),
    );

    const response = await POST(
      makeRequest(form),
    );

    expect(response.status).toBe(400);
  });
});

describe("analysis API responses", () => {
  it("returns the analysis result", async () => {
    const response = await POST(
      makeRequest(),
    );

    const data = await response.json();

    expect(data.answer)
      .toBe("Revenue increased.");

    expect(data.access_token)
      .toBeUndefined();
  });

  it("prevents caching of business results", async () => {
    const response = await POST(
      makeRequest(),
    );

    expect(
      response.headers.get("Cache-Control"),
    ).toContain("no-store");
  });

  it("handles backend service errors", async () => {
    vi.mocked(executeAnalysis)
      .mockRejectedValueOnce(
        new BackendError(
          503,
          "Service unavailable.",
        ),
      );

    const response = await POST(
      makeRequest(),
    );

    expect(response.status).toBe(503);
  });

  it("does not expose unexpected exception details", async () => {
    vi.mocked(executeAnalysis)
      .mockRejectedValueOnce(
        new Error("Private diagnostic information"),
      );

    const response = await POST(
      makeRequest(),
    );

    expect(response.status).toBe(500);

    expect(
      await response.text(),
    ).not.toContain(
      "Private diagnostic information",
    );
  });
});
