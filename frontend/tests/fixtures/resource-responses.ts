import type {
  DatasetProfileResponse,
} from "@/types/dataset";

import type {
  DocumentMetadata,
  DocumentListResponse,
  DocumentUploadResponse,
  DocumentDeleteResponse,
} from "@/types/document";

export const resourceId =
  "00000000-0000-4000-8000-000000000001";

export function createDatasetProfile(): DatasetProfileResponse {
  return {
    filename: "sales.csv",
    file_size_bytes: 100,

    summary: {
      rows: 3,
      columns: 2,
      numeric_columns: 1,
      categorical_columns: 1,
      missing_values: 1,
      missing_percentage: 16.67,
      duplicate_rows: 0,
      completely_empty_columns: 0,
    },

    column_profiles: [
      {
        name: "region",
        dtype: "str",
        category: "categorical",
        non_null_count: 3,
        missing_count: 0,
        missing_percentage: 0,
        unique_count: 2,
      },
      {
        name: "revenue",
        dtype: "float64",
        category: "numeric",
        non_null_count: 2,
        missing_count: 1,
        missing_percentage: 33.33,
        unique_count: 2,
      },
    ],

    numeric_summary: [
      {
        column: "revenue",
        count: 2,
        mean: 150,
        median: 150,
        standard_deviation: 70.710678,
        minimum: 100,
        maximum: 200,
        q1: 125,
        q3: 175,
      },
    ],

    categorical_summary: [
      {
        column: "region",
        unique_count: 2,
        top_values: [
          {
            value: "North",
            count: 2,
            percentage: 66.67,
          },
          {
            value: "South",
            count: 1,
            percentage: 33.33,
          },
        ],
      },
    ],

    preview: {
      columns: ["region", "revenue"],
      records: [
        ["North", 100],
        ["South", 200],
        ["North", null],
      ],
      preview_rows: 3,
      truncated: false,
    },

    warnings: [
      "Dataset contains 1 missing values.",
    ],
  };
}

export function createDocument(): DocumentMetadata {
  return {
    resource_id: resourceId,
    filename: "report.pdf",
    status: "available",
    access: "owner",
    can_delete: true,
  };
}

export function createDocumentList(): DocumentListResponse {
  return {
    documents: [createDocument()],
    limit: 20,
    offset: 0,
    has_more: false,
  };
}

export function createDocumentUpload(): DocumentUploadResponse {
  return {
    resource_id: resourceId,
    filename: "report.pdf",
    chunk_count: 3,
    status: "indexed",
  };
}

export function createDocumentDelete(): DocumentDeleteResponse {
  return {
    resource_id: resourceId,
    status: "deleted",
  };
}
