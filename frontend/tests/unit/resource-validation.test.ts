import { describe, expect, it } from "vitest";

import {
  isDatasetProfileResponse,
} from "@/lib/dataset-validation";

import {
  isDocumentMetadata,
  isDocumentListResponse,
  isDocumentUploadResponse,
  isDocumentDeleteResponse,
} from "@/lib/document-validation";

import {
  createDatasetProfile,
  createDocument,
  createDocumentList,
  createDocumentUpload,
  createDocumentDelete,
} from "../fixtures/resource-responses";

describe("Dataset response validation", () => {
  it("accepts a valid dataset profile", () => {
    expect(
      isDatasetProfileResponse(createDatasetProfile()),
    ).toBe(true);
  });

  it.each([null, undefined, [], "invalid", 100])(
    "rejects invalid root value %s",
    (value) => {
      expect(isDatasetProfileResponse(value)).toBe(false);
    },
  );

  it("rejects missing required fields", () => {
    expect(
      isDatasetProfileResponse({
        filename: "sales.csv",
      }),
    ).toBe(false);
  });

  it("rejects an invalid file size", () => {
    const response = createDatasetProfile();

    response.file_size_bytes = -1;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects oversized datasets", () => {
    const response = createDatasetProfile();

    response.file_size_bytes = 10 * 1024 * 1024 + 1;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects invalid row counts", () => {
    const response = createDatasetProfile();

    response.summary.rows = -1;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects fractional row counts", () => {
    const response = createDatasetProfile();

    response.summary.rows = 1.5;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects excessive row counts", () => {
    const response = createDatasetProfile();

    response.summary.rows = 100_001;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects excessive column counts", () => {
    const response = createDatasetProfile();

    response.summary.columns = 101;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it.each([-1, 101, NaN, Infinity])(
    "rejects invalid missing percentage %s",
    (value) => {
      const response = createDatasetProfile();

      response.summary.missing_percentage = value;

      expect(isDatasetProfileResponse(response)).toBe(false);
    },
  );

  it("rejects inconsistent column counts", () => {
    const response = createDatasetProfile();

    response.column_profiles.pop();

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects inconsistent non-null counts", () => {
    const response = createDatasetProfile();

    response.column_profiles[0].non_null_count = 20;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects invalid column categories", () => {
    const response = createDatasetProfile();

    const input = {
      ...response,
      column_profiles: [
        {
          ...response.column_profiles[0],
          category: "unknown",
        },
        response.column_profiles[1],
      ],
    };

    expect(isDatasetProfileResponse(input)).toBe(false);
  });

  it("rejects duplicate preview column names", () => {
    const response = createDatasetProfile();

    response.preview.columns = ["region", "region"];

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects incorrectly sized preview records", () => {
    const response = createDatasetProfile();

    response.preview.records[0] = ["North"];

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects inconsistent preview counts", () => {
    const response = createDatasetProfile();

    response.preview.preview_rows = 10;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects inconsistent truncation state", () => {
    const response = createDatasetProfile();

    response.preview.truncated = true;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects object-valued preview cells", () => {
    const response = createDatasetProfile();

    const input = {
      ...response,
      preview: {
        ...response.preview,
        records: [
          [{ private: "metadata" }, 100],
          ["South", 200],
          ["North", null],
        ],
      },
    };

    expect(isDatasetProfileResponse(input)).toBe(false);
  });

  it("rejects infinite numeric statistics", () => {
    const response = createDatasetProfile();

    response.numeric_summary[0].mean = Infinity;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects NaN numeric statistics", () => {
    const response = createDatasetProfile();

    response.numeric_summary[0].mean = NaN;

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("accepts null numeric statistics", () => {
    const response = createDatasetProfile();

    response.numeric_summary[0].standard_deviation = null;

    expect(isDatasetProfileResponse(response)).toBe(true);
  });

  it("rejects excessive categorical frequencies", () => {
    const response = createDatasetProfile();

    response.categorical_summary[0].top_values =
      Array.from(
        { length: 6 },
        (_, index) => ({
          value: String(index),
          count: 1,
          percentage: 33.33,
        }),
      );

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects excessive preview text length", () => {
    const response = createDatasetProfile();

    response.preview.records[0][0] = "a".repeat(251);

    expect(isDatasetProfileResponse(response)).toBe(false);
  });

  it("rejects invalid warning values", () => {
    const response = createDatasetProfile();

    expect(
      isDatasetProfileResponse({
        ...response,
        warnings: [100],
      }),
    ).toBe(false);
  });
});

describe("Document response validation", () => {
  it("accepts valid document metadata", () => {
    expect(
      isDocumentMetadata(createDocument()),
    ).toBe(true);
  });

  it("rejects malformed resource identifiers", () => {
    expect(
      isDocumentMetadata({
        ...createDocument(),
        resource_id: "../private",
      }),
    ).toBe(false);
  });

  it("rejects invalid access types", () => {
    expect(
      isDocumentMetadata({
        ...createDocument(),
        access: "public",
      }),
    ).toBe(false);
  });

  it("rejects invalid document status", () => {
    expect(
      isDocumentMetadata({
        ...createDocument(),
        status: "unknown",
      }),
    ).toBe(false);
  });

  it("rejects non-boolean deletion permission", () => {
    expect(
      isDocumentMetadata({
        ...createDocument(),
        can_delete: "true",
      }),
    ).toBe(false);
  });

  it("accepts unavailable document metadata", () => {
    expect(
      isDocumentMetadata({
        ...createDocument(),
        filename: null,
        status: "unavailable",
      }),
    ).toBe(true);
  });

  it("accepts valid document list responses", () => {
    expect(
      isDocumentListResponse(createDocumentList()),
    ).toBe(true);
  });

  it("accepts empty document lists", () => {
    expect(
      isDocumentListResponse({
        ...createDocumentList(),
        documents: [],
      }),
    ).toBe(true);
  });

  it.each([0, 51, -1, 1.5])(
    "rejects invalid pagination limit %s",
    (limit) => {
      expect(
        isDocumentListResponse({
          ...createDocumentList(),
          limit,
        }),
      ).toBe(false);
    },
  );

  it.each([-1, 10_001, 0.5])(
    "rejects invalid pagination offset %s",
    (offset) => {
      expect(
        isDocumentListResponse({
          ...createDocumentList(),
          offset,
        }),
      ).toBe(false);
    },
  );

  it("rejects duplicate document resource identifiers", () => {
    expect(
      isDocumentListResponse({
        ...createDocumentList(),
        documents: [
          createDocument(),
          createDocument(),
        ],
      }),
    ).toBe(false);
  });

  it("rejects document counts exceeding page limits", () => {
    const second = {
      ...createDocument(),
      resource_id: "00000000-0000-4000-8000-000000000002",
    };

    expect(
      isDocumentListResponse({
        ...createDocumentList(),
        limit: 1,
        documents: [
          createDocument(),
          second,
        ],
      }),
    ).toBe(false);
  });

  it("rejects invalid has_more values", () => {
    expect(
      isDocumentListResponse({
        ...createDocumentList(),
        has_more: "true",
      }),
    ).toBe(false);
  });

  it("accepts valid document upload responses", () => {
    expect(
      isDocumentUploadResponse(createDocumentUpload()),
    ).toBe(true);
  });

  it.each([0, -1, 1.5, 1001])(
    "rejects invalid chunk count %s",
    (chunk_count) => {
      expect(
        isDocumentUploadResponse({
          ...createDocumentUpload(),
          chunk_count,
        }),
      ).toBe(false);
    },
  );

  it("rejects unexpected upload status", () => {
    expect(
      isDocumentUploadResponse({
        ...createDocumentUpload(),
        status: "pending",
      }),
    ).toBe(false);
  });

  it("accepts completed deletion responses", () => {
    expect(
      isDocumentDeleteResponse(createDocumentDelete()),
    ).toBe(true);
  });

  it("accepts pending storage cleanup", () => {
    expect(
      isDocumentDeleteResponse({
        ...createDocumentDelete(),
        status: "cleanup_pending",
      }),
    ).toBe(true);
  });

  it("rejects invalid deletion status", () => {
    expect(
      isDocumentDeleteResponse({
        ...createDocumentDelete(),
        status: "unknown",
      }),
    ).toBe(false);
  });

  it("rejects malformed deletion resource identifiers", () => {
    expect(
      isDocumentDeleteResponse({
        ...createDocumentDelete(),
        resource_id: "invalid",
      }),
    ).toBe(false);
  });
});
