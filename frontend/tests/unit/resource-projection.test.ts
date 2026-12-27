import { describe, expect, it } from "vitest";

import {
  projectDatasetProfile,
} from "@/lib/dataset-projection";

import {
  projectDocumentMetadata,
  projectDocumentList,
  projectDocumentUpload,
  projectDocumentDelete,
} from "@/lib/document-projection";

import {
  createDatasetProfile,
  createDocument,
  createDocumentList,
  createDocumentUpload,
  createDocumentDelete,
} from "../fixtures/resource-responses";

describe("Dataset response projection", () => {
  it("preserves all approved dataset fields", () => {
    const profile = createDatasetProfile();

    expect(projectDatasetProfile(profile))
      .toEqual(profile);
  });

  it("removes unexpected top-level fields", () => {
    const profile = {
      ...createDatasetProfile(),
      internal_path: "/private/datasets/sales.csv",
      debug_metadata: "private diagnostic",
    };

    expect(projectDatasetProfile(profile))
      .toEqual(createDatasetProfile());
  });

  it("removes unexpected summary fields", () => {
    const profile = createDatasetProfile();

    const input = {
      ...profile,
      summary: {
        ...profile.summary,
        internal_id: "private",
      },
    };

    expect(projectDatasetProfile(input))
      .toEqual(profile);
  });

  it("removes unexpected column metadata", () => {
    const profile = createDatasetProfile();

    const input = {
      ...profile,
      column_profiles: profile.column_profiles.map(
        (column) => ({
          ...column,
          internal_metadata: "private",
        }),
      ),
    };

    expect(projectDatasetProfile(input))
      .toEqual(profile);
  });

  it("removes unexpected numeric statistics fields", () => {
    const profile = createDatasetProfile();

    const input = {
      ...profile,
      numeric_summary: profile.numeric_summary.map(
        (column) => ({
          ...column,
          debug_value: "private",
        }),
      ),
    };

    expect(projectDatasetProfile(input))
      .toEqual(profile);
  });

  it("removes unexpected categorical summary fields", () => {
    const profile = createDatasetProfile();

    const input = {
      ...profile,
      categorical_summary: profile.categorical_summary.map(
        (column) => ({
          ...column,
          internal_metadata: "private",
        }),
      ),
    };

    expect(projectDatasetProfile(input))
      .toEqual(profile);
  });

  it("removes unexpected nested frequency fields", () => {
    const profile = createDatasetProfile();

    const input = {
      ...profile,
      categorical_summary: profile.categorical_summary.map(
        (column) => ({
          ...column,
          top_values: column.top_values.map(
            (item) => ({
              ...item,
              private_identifier: "private",
            }),
          ),
        }),
      ),
    };

    expect(projectDatasetProfile(input))
      .toEqual(profile);
  });

  it("removes unexpected preview metadata", () => {
    const profile = createDatasetProfile();

    const input = {
      ...profile,
      preview: {
        ...profile.preview,
        source_path: "/private/sales.csv",
      },
    };

    expect(projectDatasetProfile(input))
      .toEqual(profile);
  });

  it("preserves null numeric statistics", () => {
    const profile = createDatasetProfile();

    profile.numeric_summary[0].standard_deviation = null;

    expect(
      projectDatasetProfile(profile)
        .numeric_summary[0].standard_deviation,
    ).toBeNull();
  });

  it("preserves null preview cells", () => {
    const profile = createDatasetProfile();

    expect(
      projectDatasetProfile(profile)
        .preview.records[2][1],
    ).toBeNull();
  });

  it("does not mutate the original response", () => {
    const profile = createDatasetProfile();

    const original = structuredClone(profile);

    projectDatasetProfile(profile);

    expect(profile).toEqual(original);
  });

  it("copies nested objects and arrays independently", () => {
    const profile = createDatasetProfile();
    const result = projectDatasetProfile(profile);

    result.summary.rows = 10;
    result.column_profiles[0].name = "changed";
    result.preview.records[0][0] = "changed";
    result.warnings.push("changed");

    expect(profile.summary.rows).toBe(3);
    expect(profile.column_profiles[0].name).toBe("region");
    expect(profile.preview.records[0][0]).toBe("North");
    expect(profile.warnings).toHaveLength(1);
  });
});

describe("Document response projection", () => {
  it("preserves approved document metadata", () => {
    const document = createDocument();

    expect(projectDocumentMetadata(document))
      .toEqual(document);
  });

  it("removes private document metadata", () => {
    const document = {
      ...createDocument(),
      owner_email: "private@example.invalid",
      storage_path: "/private/report.pdf",
      embedding: [0.1, 0.2, 0.3],
    };

    expect(projectDocumentMetadata(document))
      .toEqual(createDocument());
  });

  it("preserves unavailable document metadata", () => {
    const document = createDocument();

    document.filename = null;
    document.status = "unavailable";

    expect(projectDocumentMetadata(document))
      .toEqual(document);
  });

  it("preserves document permissions", () => {
    const document = createDocument();

    document.access = "granted";
    document.can_delete = false;

    expect(projectDocumentMetadata(document))
      .toEqual(document);
  });

  it("preserves approved document list fields", () => {
    const response = createDocumentList();

    expect(projectDocumentList(response))
      .toEqual(response);
  });

  it("removes unexpected document list fields", () => {
    const response = {
      ...createDocumentList(),
      internal_count: 500,
      access_token: "private",
    };

    expect(projectDocumentList(response))
      .toEqual(createDocumentList());
  });

  it("removes private fields from nested documents", () => {
    const response = createDocumentList();

    const input = {
      ...response,
      documents: response.documents.map(
        (document) => ({
          ...document,
          private_metadata: "private",
        }),
      ),
    };

    expect(projectDocumentList(input))
      .toEqual(response);
  });

  it("preserves empty document lists", () => {
    const response = createDocumentList();

    response.documents = [];

    expect(projectDocumentList(response))
      .toEqual(response);
  });

  it("preserves document pagination", () => {
    const response = createDocumentList();

    response.offset = 20;
    response.has_more = true;

    expect(projectDocumentList(response))
      .toEqual(response);
  });

  it("removes unexpected upload response fields", () => {
    const response = {
      ...createDocumentUpload(),
      chunk_ids: ["private-chunk"],
      embedding_model: "internal-model",
    };

    expect(projectDocumentUpload(response))
      .toEqual(createDocumentUpload());
  });

  it("preserves approved upload fields", () => {
    const response = createDocumentUpload();

    expect(projectDocumentUpload(response))
      .toEqual(response);
  });

  it("removes unexpected deletion response fields", () => {
    const response = {
      ...createDocumentDelete(),
      storage_error: "private diagnostic",
    };

    expect(projectDocumentDelete(response))
      .toEqual(createDocumentDelete());
  });

  it("preserves cleanup pending status", () => {
    const response = createDocumentDelete();

    response.status = "cleanup_pending";

    expect(projectDocumentDelete(response))
      .toEqual(response);
  });
});
