import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));

import {
  readBoundedRequestBody,
  parseBoundedMultipart,
  parseFileUpload,
} from "@/lib/server/upload-request";

const url = "http://localhost:3000/api/upload";

function makeRequest(
  body: BodyInit | null,
  headers?: HeadersInit,
) {
  return new Request(url, {
    method: "POST",
    body,
    headers,
  });
}

describe("Bounded request reader", () => {
  it("reads valid request bytes", async () => {
    const result = await readBoundedRequestBody(
      makeRequest("hello"),
      10,
    );

    expect(
      new TextDecoder().decode(result),
    ).toBe("hello");
  });

  it("accepts the exact byte limit", async () => {
    const result = await readBoundedRequestBody(
      makeRequest("12345"),
      5,
    );

    expect(result.byteLength).toBe(5);
  });

  it("rejects missing request bodies", async () => {
    await expect(
      readBoundedRequestBody(
        makeRequest(null),
        10,
      ),
    ).rejects.toMatchObject({
      status: 400,
    });
  });

  it.each(["-1", "1.5", "invalid"])(
    "rejects invalid declared length %s",
    async (length) => {
      await expect(
        readBoundedRequestBody(
          makeRequest("test", {
            "Content-Length": length,
          }),
          10,
        ),
      ).rejects.toMatchObject({
        status: 400,
      });
    },
  );

  it("rejects excessive declared lengths", async () => {
    await expect(
      readBoundedRequestBody(
        makeRequest("test", {
          "Content-Length": "11",
        }),
        10,
      ),
    ).rejects.toMatchObject({
      status: 413,
    });
  });

  it("rejects excessive actual body sizes", async () => {
    await expect(
      readBoundedRequestBody(
        makeRequest("123456"),
        5,
      ),
    ).rejects.toMatchObject({
      status: 413,
    });
  });

  it("does not trust an understated declared length", async () => {
    await expect(
      readBoundedRequestBody(
        makeRequest("123456", {
          "Content-Length": "1",
        }),
        5,
      ),
    ).rejects.toMatchObject({
      status: 413,
    });
  });

  it("cancels an oversized request stream", async () => {
    const cancel = vi.fn();

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new Uint8Array(8),
        );

        controller.enqueue(
          new Uint8Array(8),
        );
      },

      cancel,
    });

    const options: RequestInit & {
      duplex: "half";
    } = {
      method: "POST",
      body: stream,
      duplex: "half",
    };

    const request = new Request(url, options);

    await expect(
      readBoundedRequestBody(request, 10),
    ).rejects.toMatchObject({
      status: 413,
    });

    expect(cancel).toHaveBeenCalledOnce();

    expect(request.body?.locked).toBe(false);
  });

  it("preserves multiple valid stream chunks", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();

        controller.enqueue(
          encoder.encode("abc"),
        );

        controller.enqueue(
          encoder.encode("def"),
        );

        controller.close();
      },
    });

    const options: RequestInit & {
      duplex: "half";
    } = {
      method: "POST",
      body: stream,
      duplex: "half",
    };

    const request = new Request(url, options);

    const result = await readBoundedRequestBody(
      request,
      6,
    );

    expect(
      new TextDecoder().decode(result),
    ).toBe("abcdef");

    expect(request.body?.locked).toBe(false);
  });
});

describe("Bounded multipart parser", () => {
  it("rejects invalid content types", async () => {
    await expect(
      parseBoundedMultipart(
        makeRequest("hello", {
          "Content-Type": "text/plain",
        }),
        100,
      ),
    ).rejects.toMatchObject({
      status: 415,
    });
  });

  it("rejects multipart requests with invalid boundaries", async () => {
    await expect(
      parseBoundedMultipart(
        makeRequest("invalid", {
          "Content-Type":
            "multipart/form-data; boundary=test",
        }),
        100,
      ),
    ).rejects.toMatchObject({
      status: 400,
    });
  });

  it("accepts a valid multipart attachment", async () => {
    const form = new FormData();

    form.set(
      "file",
      new File(["hello"], "sales.csv"),
    );

    const result = await parseBoundedMultipart(
      makeRequest(form),
      1024,
    );

    expect(result.get("file"))
      .toBeInstanceOf(File);
  });

  it("rebuilds the validated dataset upload", async () => {
    const form = new FormData();

    form.set(
      "file",
      new File(["hello"], "sales.csv"),
    );

    const result = await parseFileUpload(
      makeRequest(form),
      "dataset",
    );

    expect([...result.keys()]).toEqual(["file"]);

    const file = result.get("file") as File;

    expect(file.name).toBe("sales.csv");
    expect(await file.text()).toBe("hello");
  });

  it("rebuilds the validated document upload", async () => {
    const form = new FormData();

    form.set(
      "file",
      new File(["test"], "report.pdf"),
    );

    const result = await parseFileUpload(
      makeRequest(form),
      "document",
    );

    expect([...result.keys()]).toEqual(["file"]);

    expect(
      (result.get("file") as File).name,
    ).toBe("report.pdf");
  });
});
