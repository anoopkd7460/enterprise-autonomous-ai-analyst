import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  uploadDatasetForProfiling,
} from "@/services/dataset-service";

import {
  fetchDocuments,
  fetchDocument,
  uploadBusinessDocument,
  removeBusinessDocument,
} from "@/services/document-service";

import {
  MAX_UPLOAD_BYTES,
} from "@/lib/upload-validation";

import {
  resourceId,
  createDatasetProfile,
  createDocument,
  createDocumentList,
  createDocumentUpload,
  createDocumentDelete,
} from "../fixtures/resource-responses";

const fetchMock = vi.fn<typeof fetch>();

const alternateId =
  "00000000-0000-4000-8000-000000000002";

function respond(
  payload: unknown,
  status = 200,
) {
  fetchMock.mockResolvedValueOnce(
    Response.json(payload, { status }),
  );
}

function makeFile(
  filename = "sales.csv",
  content: BlobPart[] = ["region,revenue\nNorth,100"],
) {
  return new File(content, filename);
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("Browser dataset service", () => {
  it("profiles a valid CSV file", async () => {
    const profile = createDatasetProfile();

    respond(profile);

    await expect(
      uploadDatasetForProfiling(makeFile()),
    ).resolves.toEqual(profile);
  });

  it("accepts XLSX attachments", async () => {
    respond(createDatasetProfile());

    await uploadDatasetForProfiling(
      makeFile("sales.xlsx"),
    );

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("constructs a multipart profiling request", async () => {
    respond(createDatasetProfile());

    await uploadDatasetForProfiling(makeFile());

    const [path, options] = fetchMock.mock.calls[0];

    expect(path).toBe("/api/datasets/profile");
    expect(options?.method).toBe("POST");

    const form = options?.body as FormData;

    expect([...form.keys()]).toEqual(["file"]);

    const file = form.get("file") as File;

    expect(file.name).toBe("sales.csv");
    expect(await file.text())
      .toBe("region,revenue\nNorth,100");
  });

  it("uses same-origin credentials and disables caching", async () => {
    respond(createDatasetProfile());

    await uploadDatasetForProfiling(makeFile());

    const options = fetchMock.mock.calls[0][1];

    expect(options?.credentials).toBe("same-origin");
    expect(options?.cache).toBe("no-store");
    expect(options?.redirect).toBe("error");

    expect(
      new Headers(options?.headers).get("Accept"),
    ).toBe("application/json");
  });

  it.each(["sales.exe", "sales.pdf", "sales.txt"])(
    "rejects unsupported dataset %s before network access",
    async (filename) => {
      await expect(
        uploadDatasetForProfiling(makeFile(filename)),
      ).rejects.toMatchObject({
        status: 400,
      });

      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("rejects empty datasets", async () => {
    await expect(
      uploadDatasetForProfiling(
        makeFile("sales.csv", [""]),
      ),
    ).rejects.toMatchObject({
      status: 400,
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects oversized datasets before network access", async () => {
    await expect(
      uploadDatasetForProfiling(
        makeFile(
          "sales.csv",
          [new Uint8Array(MAX_UPLOAD_BYTES + 1)],
        ),
      ),
    ).rejects.toMatchObject({
      status: 400,
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed dataset responses", async () => {
    respond({ filename: "sales.csv" });

    await expect(
      uploadDatasetForProfiling(makeFile()),
    ).rejects.toMatchObject({
      status: 502,
    });
  });

  it("rejects statistically inconsistent dataset responses", async () => {
    const profile = createDatasetProfile();

    profile.summary.missing_values = 10;

    respond(profile);

    await expect(
      uploadDatasetForProfiling(makeFile()),
    ).rejects.toMatchObject({
      status: 502,
    });
  });

  it("preserves expired session errors", async () => {
    respond(
      { message: "Your session has expired." },
      401,
    );

    await expect(
      uploadDatasetForProfiling(makeFile()),
    ).rejects.toMatchObject({
      status: 401,
      message: "Your session has expired.",
    });
  });

  it("handles unavailable network transport", async () => {
    fetchMock.mockRejectedValueOnce(
      new Error("Private network diagnostic"),
    );

    await expect(
      uploadDatasetForProfiling(makeFile()),
    ).rejects.toMatchObject({
      status: 503,
      message: "Unable to connect to the application.",
    });
  });
});

describe("Browser document listing service", () => {
  it("loads the default document page", async () => {
    respond(createDocumentList());

    await expect(fetchDocuments())
      .resolves.toEqual(createDocumentList());

    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/documents?limit=20&offset=0",
    );
  });

  it("loads requested pagination", async () => {
    const page = {
      ...createDocumentList(),
      limit: 10,
      offset: 20,
    };

    respond(page);

    await expect(fetchDocuments(10, 20))
      .resolves.toEqual(page);

    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/documents?limit=10&offset=20",
    );
  });

  it.each([
    [0, 0],
    [51, 0],
    [-1, 0],
    [1.5, 0],
    [20, -1],
    [20, 10001],
    [20, 0.5],
    [NaN, 0],
    [20, Infinity],
  ])(
    "rejects invalid pagination %s / %s",
    async (limit, offset) => {
      await expect(
        fetchDocuments(limit, offset),
      ).rejects.toMatchObject({
        status: 400,
      });

      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("accepts maximum permitted pagination", async () => {
    const page = {
      ...createDocumentList(),
      limit: 50,
      offset: 10000,
    };

    respond(page);

    await expect(fetchDocuments(50, 10000))
      .resolves.toEqual(page);
  });

  it("rejects mismatched response limits", async () => {
    respond({
      ...createDocumentList(),
      limit: 10,
    });

    await expect(fetchDocuments())
      .rejects.toMatchObject({
        status: 502,
      });
  });

  it("rejects mismatched response offsets", async () => {
    respond({
      ...createDocumentList(),
      offset: 20,
    });

    await expect(fetchDocuments())
      .rejects.toMatchObject({
        status: 502,
      });
  });

  it("rejects malformed document lists", async () => {
    respond({
      documents: "invalid",
    });

    await expect(fetchDocuments())
      .rejects.toMatchObject({
        status: 502,
      });
  });

  it("accepts an empty document library", async () => {
    const page = {
      ...createDocumentList(),
      documents: [],
    };

    respond(page);

    await expect(fetchDocuments())
      .resolves.toEqual(page);
  });
});

describe("Browser document detail service", () => {
  it("retrieves an authorized document", async () => {
    respond(createDocument());

    await expect(fetchDocument(resourceId))
      .resolves.toEqual(createDocument());

    expect(fetchMock.mock.calls[0][0]).toBe(
      `/api/documents/${resourceId}`,
    );
  });

  it.each(["invalid", "../private", ""])(
    "rejects malformed document identifier %s",
    async (id) => {
      await expect(fetchDocument(id))
        .rejects.toMatchObject({
          status: 400,
        });

      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("rejects mismatched document identifiers", async () => {
    respond({
      ...createDocument(),
      resource_id: alternateId,
    });

    await expect(fetchDocument(resourceId))
      .rejects.toMatchObject({
        status: 502,
      });
  });

  it("preserves unavailable document metadata", async () => {
    const document = {
      ...createDocument(),
      filename: null,
      status: "unavailable",
    };

    respond(document);

    await expect(fetchDocument(resourceId))
      .resolves.toEqual(document);
  });

  it("preserves resource access denial", async () => {
    respond(
      { message: "Document not found." },
      404,
    );

    await expect(fetchDocument(resourceId))
      .rejects.toMatchObject({
        status: 404,
      });
  });
});

describe("Browser document upload service", () => {
  it.each(["report.pdf", "report.xlsx"])(
    "accepts supported document %s",
    async (filename) => {
      const result = {
        ...createDocumentUpload(),
        filename,
      };

      respond(result, 201);

      await expect(
        uploadBusinessDocument(makeFile(filename)),
      ).resolves.toEqual(result);
    },
  );

  it("constructs a multipart document request", async () => {
    respond(createDocumentUpload(), 201);

    await uploadBusinessDocument(
      makeFile("report.pdf", ["report content"]),
    );

    const [path, options] = fetchMock.mock.calls[0];

    expect(path).toBe("/api/documents");
    expect(options?.method).toBe("POST");

    const form = options?.body as FormData;
    const file = form.get("file") as File;

    expect([...form.keys()]).toEqual(["file"]);
    expect(file.name).toBe("report.pdf");
    expect(await file.text()).toBe("report content");
  });

  it.each(["report.csv", "report.exe", "report.txt"])(
    "rejects unsupported document %s",
    async (filename) => {
      await expect(
        uploadBusinessDocument(makeFile(filename)),
      ).rejects.toMatchObject({
        status: 400,
      });

      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("rejects empty documents", async () => {
    await expect(
      uploadBusinessDocument(
        makeFile("report.pdf", [""]),
      ),
    ).rejects.toMatchObject({
      status: 400,
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects oversized documents", async () => {
    await expect(
      uploadBusinessDocument(
        makeFile(
          "report.pdf",
          [new Uint8Array(MAX_UPLOAD_BYTES + 1)],
        ),
      ),
    ).rejects.toMatchObject({
      status: 400,
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed upload responses", async () => {
    respond({
      ...createDocumentUpload(),
      chunk_count: -1,
    }, 201);

    await expect(
      uploadBusinessDocument(makeFile("report.pdf")),
    ).rejects.toMatchObject({
      status: 502,
    });
  });

  it("preserves upload timeout responses without retrying", async () => {
    respond(
      { message: "The operation timed out." },
      504,
    );

    await expect(
      uploadBusinessDocument(makeFile("report.pdf")),
    ).rejects.toMatchObject({
      status: 504,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("Browser document deletion service", () => {
  it("deletes the requested document", async () => {
    respond(createDocumentDelete());

    await expect(
      removeBusinessDocument(resourceId),
    ).resolves.toEqual(createDocumentDelete());

    const [path, options] = fetchMock.mock.calls[0];

    expect(path).toBe(`/api/documents/${resourceId}`);
    expect(options?.method).toBe("DELETE");
  });

  it("preserves pending storage cleanup", async () => {
    const result = {
      ...createDocumentDelete(),
      status: "cleanup_pending",
    };

    respond(result, 202);

    await expect(
      removeBusinessDocument(resourceId),
    ).resolves.toEqual(result);
  });

  it("rejects malformed deletion identifiers", async () => {
    await expect(
      removeBusinessDocument("../private"),
    ).rejects.toMatchObject({
      status: 400,
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects mismatched deletion identifiers", async () => {
    respond({
      ...createDocumentDelete(),
      resource_id: alternateId,
    });

    await expect(
      removeBusinessDocument(resourceId),
    ).rejects.toMatchObject({
      status: 502,
    });
  });

  it("rejects invalid deletion statuses", async () => {
    respond({
      ...createDocumentDelete(),
      status: "unknown",
    });

    await expect(
      removeBusinessDocument(resourceId),
    ).rejects.toMatchObject({
      status: 502,
    });
  });

  it("preserves authorization failures", async () => {
    respond(
      { message: "This operation is not permitted." },
      403,
    );

    await expect(
      removeBusinessDocument(resourceId),
    ).rejects.toMatchObject({
      status: 403,
    });
  });
});
