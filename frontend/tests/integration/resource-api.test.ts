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

import {
  POST as profileDataset,
} from "@/app/api/datasets/profile/route";

import {
  GET as listDocuments,
  POST as uploadDocument,
} from "@/app/api/documents/route";

import {
  GET as getDocument,
  DELETE as deleteDocument,
} from "@/app/api/documents/[resourceId]/route";

import {
  getSessionToken,
  clearSession,
} from "@/lib/server/session";

import {
  fetchCurrentUser,
} from "@/lib/server/auth-service";

import {
  BackendError,
} from "@/lib/server/backend-client";

import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_REQUEST_BYTES,
} from "@/lib/upload-validation";

import type { UserRole } from "@/types/auth";

import {
  resourceId,
  createDatasetProfile,
  createDocument,
  createDocumentList,
  createDocumentUpload,
  createDocumentDelete,
} from "../fixtures/resource-responses";

const origin = "http://localhost:3000";
const backendOrigin = "http://127.0.0.1:8000";
const token = "test-session-token";

const fetchMock = vi.fn<typeof fetch>();

const alternateId =
  "00000000-0000-4000-8000-000000000002";

function setRole(
  role: UserRole,
  active = true,
) {
  vi.mocked(fetchCurrentUser).mockResolvedValue({
    id: "resource-test-user",
    email: `${role}@example.invalid`,
    role,
    is_active: active,
  });
}

function respond(
  payload: unknown,
  status = 200,
) {
  fetchMock.mockResolvedValueOnce(
    Response.json(payload, { status }),
  );
}

function formWithFile(
  filename = "sales.csv",
  contents: BlobPart[] = ["region,revenue\nNorth,100"],
): FormData {
  const form = new FormData();

  form.set(
    "file",
    new File(contents, filename),
  );

  return form;
}

function uploadRequest(
  path: string,
  form = formWithFile(),
  requestOrigin: string | null = origin,
): Request {
  const headers = new Headers();

  if (requestOrigin !== null) {
    headers.set("Origin", requestOrigin);
  }

  return new Request(
    `${origin}${path}`,
    {
      method: "POST",
      headers,
      body: form,
    },
  );
}

function listRequest(query = "") {
  return new Request(
    `${origin}/api/documents${query}`,
  );
}

function detailRequest() {
  return new Request(
    `${origin}/api/documents/${resourceId}`,
  );
}

function deleteRequest(
  requestOrigin: string | null = origin,
) {
  const headers = new Headers();

  if (requestOrigin !== null) {
    headers.set("Origin", requestOrigin);
  }

  return new Request(
    `${origin}/api/documents/${resourceId}`,
    {
      method: "DELETE",
      headers,
    },
  );
}

function context(id = resourceId) {
  return {
    params: Promise.resolve({
      resourceId: id,
    }),
  };
}

beforeEach(() => {
  vi.resetAllMocks();

  vi.stubEnv("APP_ORIGIN", origin);
  vi.stubEnv("BACKEND_API_URL", backendOrigin);
  vi.stubGlobal("fetch", fetchMock);

  vi.mocked(getSessionToken)
    .mockResolvedValue(token);

  vi.mocked(clearSession)
    .mockResolvedValue(undefined);

  setRole("analyst");
});

describe("Resource API authentication", () => {
  it("rejects unauthenticated dataset uploads", async () => {
    vi.mocked(getSessionToken)
      .mockResolvedValue(null);

    const response = await profileDataset(
      uploadRequest("/api/datasets/profile"),
    );

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated document listings", async () => {
    vi.mocked(getSessionToken)
      .mockResolvedValue(null);

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated document uploads", async () => {
    vi.mocked(getSessionToken)
      .mockResolvedValue(null);

    const response = await uploadDocument(
      uploadRequest(
        "/api/documents",
        formWithFile("report.pdf"),
      ),
    );

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated document detail access", async () => {
    vi.mocked(getSessionToken)
      .mockResolvedValue(null);

    const response = await getDocument(
      detailRequest(),
      context(),
    );

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated document deletion", async () => {
    vi.mocked(getSessionToken)
      .mockResolvedValue(null);

    const response = await deleteDocument(
      deleteRequest(),
      context(),
    );

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clears expired authentication sessions", async () => {
    vi.mocked(fetchCurrentUser)
      .mockRejectedValueOnce(
        new BackendError(401, "Expired session."),
      );

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(401);
    expect(clearSession).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects inactive accounts", async () => {
    setRole("admin", false);

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Resource API role authorization", () => {
  it("blocks viewer dataset profiling", async () => {
    setRole("viewer");

    const response = await profileDataset(
      uploadRequest("/api/datasets/profile"),
    );

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks viewer document uploads", async () => {
    setRole("viewer");

    const response = await uploadDocument(
      uploadRequest(
        "/api/documents",
        formWithFile("report.pdf"),
      ),
    );

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks viewer document deletion", async () => {
    setRole("viewer");

    const response = await deleteDocument(
      deleteRequest(),
      context(),
    );

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("permits viewer document listings", async () => {
    setRole("viewer");

    respond({
      ...createDocumentList(),
      documents: [{
        ...createDocument(),
        access: "granted",
        can_delete: false,
      }],
    });

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(200);

    const data = await response.json();

    expect(data.documents[0].can_delete).toBe(false);
  });

  it("permits authorized viewer document detail access", async () => {
    setRole("viewer");

    respond({
      ...createDocument(),
      access: "granted",
      can_delete: false,
    });

    const response = await getDocument(
      detailRequest(),
      context(),
    );

    expect(response.status).toBe(200);
  });

  it.each(["admin", "analyst"] as const)(
    "allows %s dataset profiling",
    async (role) => {
      setRole(role);
      respond(createDatasetProfile());

      const response = await profileDataset(
        uploadRequest("/api/datasets/profile"),
      );

      expect(response.status).toBe(200);
    },
  );

  it.each(["admin", "analyst"] as const)(
    "allows %s document uploads",
    async (role) => {
      setRole(role);
      respond(createDocumentUpload(), 201);

      const response = await uploadDocument(
        uploadRequest(
          "/api/documents",
          formWithFile("report.pdf"),
        ),
      );

      expect(response.status).toBe(201);
    },
  );

  it("preserves backend resource-level deletion denial", async () => {
    respond(
      { detail: "Private resource information" },
      404,
    );

    const response = await deleteDocument(
      deleteRequest(),
      context(),
    );

    expect(response.status).toBe(404);

    expect(await response.text())
      .not.toContain("Private resource information");
  });
});

describe("Resource API origin protection", () => {
  it.each([
    null,
    "https://untrusted.example",
    "http://localhost:3001",
  ])(
    "rejects dataset upload origin %s",
    async (requestOrigin) => {
      const response = await profileDataset(
        uploadRequest(
          "/api/datasets/profile",
          formWithFile(),
          requestOrigin,
        ),
      );

      expect(response.status).toBe(403);

      expect(getSessionToken)
        .not.toHaveBeenCalled();

      expect(fetchMock)
        .not.toHaveBeenCalled();
    },
  );

  it.each([
    null,
    "https://untrusted.example",
  ])(
    "rejects document upload origin %s",
    async (requestOrigin) => {
      const response = await uploadDocument(
        uploadRequest(
          "/api/documents",
          formWithFile("report.pdf"),
          requestOrigin,
        ),
      );

      expect(response.status).toBe(403);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    null,
    "https://untrusted.example",
  ])(
    "rejects document deletion origin %s",
    async (requestOrigin) => {
      const response = await deleteDocument(
        deleteRequest(requestOrigin),
        context(),
      );

      expect(response.status).toBe(403);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("fails closed when application origin is missing", async () => {
    vi.stubEnv("APP_ORIGIN", "");

    const response = await profileDataset(
      uploadRequest("/api/datasets/profile"),
    );

    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Resource API multipart validation", () => {
  it("rejects unsupported dataset extensions", async () => {
    const response = await profileDataset(
      uploadRequest(
        "/api/datasets/profile",
        formWithFile("invalid.exe"),
      ),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unsupported document extensions", async () => {
    const response = await uploadDocument(
      uploadRequest(
        "/api/documents",
        formWithFile("invalid.csv"),
      ),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects duplicate file fields", async () => {
    const form = formWithFile();

    form.append(
      "file",
      new File(["another"], "another.csv"),
    );

    const response = await profileDataset(
      uploadRequest(
        "/api/datasets/profile",
        form,
      ),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unexpected upload fields", async () => {
    const form = formWithFile();

    form.set("role", "admin");

    const response = await profileDataset(
      uploadRequest(
        "/api/datasets/profile",
        form,
      ),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects missing file fields", async () => {
    const response = await profileDataset(
      uploadRequest(
        "/api/datasets/profile",
        new FormData(),
      ),
    );

    expect(response.status).toBe(400);
  });

  it("rejects string file attachments", async () => {
    const form = new FormData();

    form.set("file", "not a file");

    const response = await profileDataset(
      uploadRequest(
        "/api/datasets/profile",
        form,
      ),
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects empty file attachments", async () => {
    const response = await profileDataset(
      uploadRequest(
        "/api/datasets/profile",
        formWithFile("sales.csv", [""]),
      ),
    );

    expect(response.status).toBe(400);
  });

  it("rejects non-multipart request bodies", async () => {
    const request = new Request(
      `${origin}/api/datasets/profile`,
      {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
        },
        body: "{}",
      },
    );

    const response = await profileDataset(request);

    expect(response.status).toBe(415);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed multipart bodies", async () => {
    const request = new Request(
      `${origin}/api/documents`,
      {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type":
            "multipart/form-data; boundary=broken",
        },
        body: "invalid multipart content",
      },
    );

    const response = await uploadDocument(request);

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects excessive declared request lengths", async () => {
    const request = uploadRequest(
      "/api/datasets/profile",
    );

    request.headers.set(
      "Content-Length",
      String(MAX_UPLOAD_REQUEST_BYTES + 1),
    );

    const response = await profileDataset(request);

    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects invalid declared request lengths", async () => {
    const request = uploadRequest(
      "/api/datasets/profile",
    );

    request.headers.set(
      "Content-Length",
      "-1",
    );

    const response = await profileDataset(request);

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects oversized files inside valid multipart bodies", async () => {
    const form = formWithFile(
      "sales.csv",
      [new Uint8Array(MAX_UPLOAD_BYTES + 1)],
    );

    const response = await profileDataset(
      uploadRequest(
        "/api/datasets/profile",
        form,
      ),
    );

    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects oversized bodies without a declared length", async () => {
    const form = formWithFile(
      "sales.csv",
      [
        new Uint8Array(
          MAX_UPLOAD_REQUEST_BYTES + 1,
        ),
      ],
    );

    const request = uploadRequest(
      "/api/datasets/profile",
      form,
    );

    request.headers.delete("Content-Length");

    const response = await profileDataset(request);

    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Document pagination and identifiers", () => {
  it.each([
    "?limit=0",
    "?limit=51",
    "?limit=1.5",
    "?limit=abc",
    "?limit=20&limit=30",
    "?offset=-1",
    "?offset=10001",
    "?offset=0&offset=1",
    "?unexpected=true",
    "?limit=9007199254740992",
  ])(
    "rejects invalid pagination %s",
    async (query) => {
      const response = await listDocuments(
        listRequest(query),
      );

      expect(response.status).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("forwards valid pagination to the backend", async () => {
    respond({
      ...createDocumentList(),
      limit: 10,
      offset: 20,
    });

    const response = await listDocuments(
      listRequest("?limit=10&offset=20"),
    );

    expect(response.status).toBe(200);

    expect(fetchMock.mock.calls[0][0]).toBe(
      `${backendOrigin}/api/v1/documents?limit=10&offset=20`,
    );
  });

  it("rejects mismatched pagination responses", async () => {
    respond({
      ...createDocumentList(),
      offset: 20,
    });

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(502);
  });

  it("rejects malformed document detail identifiers", async () => {
    const response = await getDocument(
      detailRequest(),
      context("../private"),
    );

    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed document deletion identifiers", async () => {
    const response = await deleteDocument(
      deleteRequest(),
      context("invalid"),
    );

    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects mismatched document detail responses", async () => {
    respond({
      ...createDocument(),
      resource_id: alternateId,
    });

    const response = await getDocument(
      detailRequest(),
      context(),
    );

    expect(response.status).toBe(502);
  });

  it("rejects mismatched document deletion responses", async () => {
    respond({
      ...createDocumentDelete(),
      resource_id: alternateId,
    });

    const response = await deleteDocument(
      deleteRequest(),
      context(),
    );

    expect(response.status).toBe(502);
  });
});

describe("Resource API response security", () => {
  it("forwards authenticated backend requests", async () => {
    respond(createDatasetProfile());

    const response = await profileDataset(
      uploadRequest("/api/datasets/profile"),
    );

    expect(response.status).toBe(200);

    const [url, options] = fetchMock.mock.calls[0];

    expect(url).toBe(
      `${backendOrigin}/api/v1/datasets/profile`,
    );

    expect(
      new Headers(options?.headers)
        .get("Authorization"),
    ).toBe(`Bearer ${token}`);

    expect(options?.method).toBe("POST");
    expect(options?.cache).toBe("no-store");
    expect(options?.redirect).toBe("error");

    const form = options?.body as FormData;

    expect(form.get("file")).toBeInstanceOf(File);
    expect((form.get("file") as File).name)
      .toBe("sales.csv");

    expect([...form.keys()]).toEqual(["file"]);
  });

  it("filters private dataset response fields", async () => {
    const profile = createDatasetProfile();

    respond({
      ...profile,
      access_token: "private-token",
      summary: {
        ...profile.summary,
        internal_path: "/private/data",
      },
    });

    const response = await profileDataset(
      uploadRequest("/api/datasets/profile"),
    );

    expect(await response.json()).toEqual(profile);
  });

  it("filters private document list fields", async () => {
    const list = createDocumentList();

    respond({
      ...list,
      debug_information: "private",
      documents: [{
        ...createDocument(),
        owner_email: "private@example.invalid",
      }],
    });

    const response = await listDocuments(
      listRequest(),
    );

    expect(await response.json()).toEqual(list);
  });

  it("filters private document detail fields", async () => {
    respond({
      ...createDocument(),
      storage_path: "/private/report.pdf",
    });

    const response = await getDocument(
      detailRequest(),
      context(),
    );

    expect(await response.json())
      .toEqual(createDocument());
  });

  it("filters private document upload fields", async () => {
    respond({
      ...createDocumentUpload(),
      embedding_model: "private-model",
    }, 201);

    const response = await uploadDocument(
      uploadRequest(
        "/api/documents",
        formWithFile("report.pdf"),
      ),
    );

    expect(response.status).toBe(201);

    expect(await response.json())
      .toEqual(createDocumentUpload());
  });

  it("filters private document deletion fields", async () => {
    respond({
      ...createDocumentDelete(),
      storage_diagnostic: "private",
    });

    const response = await deleteDocument(
      deleteRequest(),
      context(),
    );

    expect(response.status).toBe(200);

    expect(await response.json())
      .toEqual(createDocumentDelete());
  });

  it("preserves pending storage cleanup responses", async () => {
    respond({
      ...createDocumentDelete(),
      status: "cleanup_pending",
    }, 202);

    const response = await deleteDocument(
      deleteRequest(),
      context(),
    );

    expect(response.status).toBe(202);

    expect(await response.json()).toEqual({
      resource_id: resourceId,
      status: "cleanup_pending",
    });
  });

  it("prevents caching of authorized resource responses", async () => {
    respond(createDocumentList());

    const response = await listDocuments(
      listRequest(),
    );

    expect(
      response.headers.get("Cache-Control"),
    ).toContain("no-store");

    expect(
      response.headers.get("Cache-Control"),
    ).toContain("private");

    expect(
      response.headers.get("X-Content-Type-Options"),
    ).toBe("nosniff");
  });

  it("prevents caching of authorization errors", async () => {
    setRole("viewer");

    const response = await deleteDocument(
      deleteRequest(),
      context(),
    );

    expect(response.status).toBe(403);

    expect(
      response.headers.get("Cache-Control"),
    ).toContain("no-store");
  });
});

describe("Resource API backend failure handling", () => {
  it.each([
    400, 401, 403, 404, 413,
    415, 422, 429, 500, 503, 504,
  ])(
    "maps backend error %s without exposing diagnostics",
    async (status) => {
      respond({
        detail: "Private backend diagnostic information",
      }, status);

      const response = await listDocuments(
        listRequest(),
      );

      expect(response.status).toBe(status);

      expect(await response.text())
        .not.toContain(
          "Private backend diagnostic information",
        );

      if (status === 401) {
        expect(clearSession).toHaveBeenCalledOnce();
      }
    },
  );

  it("maps unexpected backend status codes safely", async () => {
    respond({ detail: "private" }, 418);

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(502);
  });

  it("rejects malformed backend JSON", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("invalid JSON"),
    );

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(502);
  });

  it("rejects invalid dataset response structures", async () => {
    respond({
      filename: "sales.csv",
    });

    const response = await profileDataset(
      uploadRequest("/api/datasets/profile"),
    );

    expect(response.status).toBe(502);
  });

  it("rejects invalid document response structures", async () => {
    respond({
      documents: "invalid",
    });

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(502);
  });

  it("handles unavailable backend transport", async () => {
    fetchMock.mockRejectedValueOnce(
      new Error("Private network diagnostic"),
    );

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(503);

    expect(await response.text())
      .not.toContain("Private network diagnostic");
  });

  it("distinguishes backend fetch timeouts", async () => {
    fetchMock.mockRejectedValueOnce(
      new DOMException(
        "Internal timeout",
        "TimeoutError",
      ),
    );

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(504);
  });

  it("rejects missing backend configuration", async () => {
    vi.stubEnv("BACKEND_API_URL", "");

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not expose unexpected application exceptions", async () => {
    vi.mocked(fetchCurrentUser)
      .mockRejectedValueOnce(
        new Error("Private exception details"),
      );

    const response = await listDocuments(
      listRequest(),
    );

    expect(response.status).toBe(500);

    expect(await response.text())
      .not.toContain("Private exception details");
  });
});
