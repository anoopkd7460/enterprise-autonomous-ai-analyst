import { expect, test } from "@playwright/test";

import {
  APP_ORIGIN,
  loginAs,
  requireE2ERuntime,
} from "./helpers/auth";

const csv = {
  name: "e2e-sales.csv",
  mimeType: "text/csv",
  buffer: Buffer.from(
    "region,revenue\nNorth,100\nSouth,200\nNorth,300\n",
    "utf8",
  ),
};

const headers = {
  Origin: APP_ORIGIN,
};

test.describe("Core application workflows", () => {
  test.beforeEach(() => {
    requireE2ERuntime();
  });

  test("CW-01: Analyst profiles a real CSV dataset", async ({
    page,
  }) => {
    await loginAs(page, "analyst");

    const response = await page.request.post(
      "/api/datasets/profile",
      {
        headers,
        multipart: { file: csv },
      },
    );

    expect(response.status()).toBe(200);

    const body = await response.json();

    expect(body.summary).toMatchObject({
      rows: 3,
      columns: 2,
      numeric_columns: 1,
      missing_values: 0,
      duplicate_rows: 0,
    });
  });

  test("CW-02: Statistics use actual dataset values", async ({
    page,
  }) => {
    await loginAs(page, "analyst");

    const response = await page.request.post(
      "/api/analytics",
      {
        headers,
        multipart: {
          file: csv,
          configuration: JSON.stringify({
            operation: "statistics",
            metric_column: "revenue",
          }),
        },
      },
    );

    expect(response.status()).toBe(200);

    const body = await response.json();

    expect(body.operation).toBe("statistics");
    expect(body.total_rows).toBe(3);

    expect(body.statistics).toMatchObject({
      column: "revenue",
      count: 3,
      mean: 200,
      median: 200,
      minimum: 100,
      maximum: 300,
    });
  });

  test("CW-03: Regional aggregation returns correct totals", async ({
    page,
  }) => {
    await loginAs(page, "analyst");

    const response = await page.request.post(
      "/api/analytics",
      {
        headers,
        multipart: {
          file: csv,
          configuration: JSON.stringify({
            operation: "group_by",
            group_column: "region",
            metric_column: "revenue",
            aggregation: "sum",
          }),
        },
      },
    );

    expect(response.status()).toBe(200);

    const body = await response.json();

    expect(body.operation).toBe("group_by");
    expect(body.visualization.observations).toHaveLength(2);

    expect(body.visualization.observations).toEqual(
      expect.arrayContaining([
        { label: "North", value: 400 },
        { label: "South", value: 200 },
      ]),
    );
  });

  test("CW-04: Unsupported dataset format is rejected", async ({
    page,
  }) => {
    await loginAs(page, "analyst");

    const response = await page.request.post(
      "/api/datasets/profile",
      {
        headers,
        multipart: {
          file: {
            name: "invalid.txt",
            mimeType: "text/plain",
            buffer: Buffer.from("Invalid dataset"),
          },
        },
      },
    );

    expect([400, 415, 422]).toContain(response.status());
  });

  test("CW-05: Invalid analytics configuration is rejected", async ({
    page,
  }) => {
    await loginAs(page, "analyst");

    const response = await page.request.post(
      "/api/analytics",
      {
        headers,
        multipart: {
          file: csv,
          configuration: JSON.stringify({
            operation: "statistics",
          }),
        },
      },
    );

    expect(response.status()).toBe(422);
  });

  test("CW-06: Viewer cannot profile or analyze datasets", async ({
    page,
  }) => {
    await loginAs(page, "viewer");

    const profile = await page.request.post(
      "/api/datasets/profile",
      {
        headers,
        multipart: { file: csv },
      },
    );

    expect(profile.status()).toBe(403);

    const analytics = await page.request.post(
      "/api/analytics",
      {
        headers,
        multipart: {
          file: csv,
          configuration: JSON.stringify({
            operation: "statistics",
            metric_column: "revenue",
          }),
        },
      },
    );

    expect(analytics.status()).toBe(403);
  });

  test("CW-07: Anonymous dataset and analytics requests are denied", async ({
    page,
  }) => {
    const profile = await page.request.post(
      "/api/datasets/profile",
      {
        headers,
        multipart: { file: csv },
      },
    );

    expect(profile.status()).toBe(401);

    const analytics = await page.request.post(
      "/api/analytics",
      {
        headers,
        multipart: {
          file: csv,
          configuration: JSON.stringify({
            operation: "statistics",
            metric_column: "revenue",
          }),
        },
      },
    );

    expect(analytics.status()).toBe(401);
  });
});

test.describe("SQL analysis workflows", () => {
  test.beforeEach(() => {
    requireE2ERuntime();
  });

  test("CW-08: Authorized analyst receives actual SQL findings", async ({
    page,
  }) => {
    await loginAs(page, "analyst");

    const response = await page.request.post(
      "/api/analysis",
      {
        headers,
        multipart: {
          question: "What are the total units sold?",
        },
      },
    );

    expect(response.status()).toBe(200);

    const body = await response.json();

    expect(body.question).toBe(
      "What are the total units sold?",
    );

    expect(body.answer).toContain(
      "Total units sold: 100",
    );
  });

  test("CW-09: Viewer cannot execute SQL analysis", async ({
    page,
  }) => {
    await loginAs(page, "viewer");

    const response = await page.request.post(
      "/api/analysis",
      {
        headers,
        multipart: {
          question: "What are the total units sold?",
        },
      },
    );

    expect(response.status()).toBe(403);
  });

  test("CW-10: Anonymous SQL analysis is denied", async ({
    page,
  }) => {
    const response = await page.request.post(
      "/api/analysis",
      {
        headers,
        multipart: {
          question: "What are the total units sold?",
        },
      },
    );

    expect(response.status()).toBe(401);
  });
});

function createPolicyPdf(): Buffer {
  const content =
    "BT /F1 12 Tf 50 750 Td " +
    "(The approved policy code is E2EPOLICY742.) Tj ET";

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R " +
      "/MediaBox [0 0 612 792] " +
      "/Resources << /Font << /F1 4 0 R >> >> " +
      "/Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(content)} >>\n` +
      `stream\n${content}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xref = Buffer.byteLength(pdf);

  pdf += `xref\n0 ${offsets.length}\n`;
  pdf += "0000000000 65535 f \n";

  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\n`;
  pdf += `startxref\n${xref}\n%%EOF\n`;

  return Buffer.from(pdf, "ascii");
}

test.describe("Document and RAG workflows", () => {
  test.beforeEach(() => {
    requireE2ERuntime();
  });

  test("CW-11: Document lifecycle and authorized RAG", async ({
    page,
    browser,
  }) => {
    test.setTimeout(180_000);

    await loginAs(page, "analyst");

    const upload = await page.request.post("/api/documents", {
      headers,
      timeout: 130_000,
      multipart: {
        file: {
          name: "e2e-policy.pdf",
          mimeType: "application/pdf",
          buffer: createPolicyPdf(),
        },
      },
    });

    expect([200, 201]).toContain(upload.status());

    const uploaded = await upload.json();
    const resourceId =
      uploaded.resource_id ?? uploaded.document?.resource_id;

    expect(typeof resourceId).toBe("string");
    expect(resourceId.length).toBeGreaterThan(0);

    const path = `/api/documents/${resourceId}`;

    try {
      const metadata = await page.request.get(path);
      expect(metadata.status()).toBe(200);

      const rag = await page.request.post("/api/analysis", {
        headers,
        multipart: {
          question: "What is the policy code in the document?",
        },
      });

      expect(rag.status()).toBe(200);
      expect((await rag.json()).answer).toContain("E2EPOLICY742");

      const context = await browser.newContext();

      try {
        const viewer = await context.newPage();
        await loginAs(viewer, "viewer");

        const denied = await viewer.request.get(path);
        expect([403, 404]).toContain(denied.status());

        const deletion = await viewer.request.delete(path, {
          headers,
        });

        expect(deletion.status()).toBe(403);
      } finally {
        await context.close();
      }
    } finally {
      const deletion = await page.request.delete(path, {
        headers,
      });

      expect(deletion.status()).toBe(200);
    }

    const removed = await page.request.get(path);
    expect([403, 404]).toContain(removed.status());

    const afterDeletion = await page.request.post("/api/analysis", {
      headers,
      multipart: {
        question: "What is the policy code in the document?",
      },
    });

    expect(afterDeletion.status()).toBe(200);
    expect((await afterDeletion.json()).answer).not.toContain(
      "E2EPOLICY742",
    );
  });

  test("CW-12: Viewer cannot upload documents", async ({ page }) => {
    await loginAs(page, "viewer");

    const response = await page.request.post("/api/documents", {
      headers,
      multipart: {
        file: {
          name: "forbidden.pdf",
          mimeType: "application/pdf",
          buffer: createPolicyPdf(),
        },
      },
    });

    expect(response.status()).toBe(403);
  });

  test("CW-13: Anonymous document access is denied", async ({ page }) => {
    const response = await page.request.get("/api/documents");
    expect(response.status()).toBe(401);
  });
});