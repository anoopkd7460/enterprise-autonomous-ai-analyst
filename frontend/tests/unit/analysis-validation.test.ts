import {
  describe,
  expect,
  it,
} from "vitest";

import {
  MAX_DATASET_BYTES,
  MAX_QUESTION_LENGTH,
  validateQuestion,
  validateDatasetFile,
  isDatasetMetadata,
  isAnalysisResponse,
} from "@/lib/analysis-validation";

const metadata = {
  filename: "sales.csv",
  rows: 100,
  columns: 5,
  numeric_columns: 3,
  missing_values: 0,
};

const response = {
  question: "Analyze sales performance",
  answer: "Revenue increased.",
  chart: null,
  dataset_metadata: null,
};

describe("question validation", () => {
  it("accepts a valid business question", () => {
    expect(
      validateQuestion("Analyze sales"),
    ).toBeNull();
  });

  it("accepts a question with three characters", () => {
    expect(
      validateQuestion("ABC"),
    ).toBeNull();
  });

  it("rejects an empty question", () => {
    expect(
      validateQuestion(""),
    ).not.toBeNull();
  });

  it("rejects whitespace-only questions", () => {
    expect(
      validateQuestion("    "),
    ).not.toBeNull();
  });

  it("rejects short trimmed questions", () => {
    expect(
      validateQuestion(" A "),
    ).not.toBeNull();
  });

  it("rejects non-string input", () => {
    expect(
      validateQuestion(null),
    ).not.toBeNull();
  });

  it("accepts the maximum question length", () => {
    expect(
      validateQuestion(
        "a".repeat(MAX_QUESTION_LENGTH),
      ),
    ).toBeNull();
  });

  it("rejects oversized questions", () => {
    expect(
      validateQuestion(
        "a".repeat(MAX_QUESTION_LENGTH + 1),
      ),
    ).not.toBeNull();
  });
});

describe("dataset validation", () => {
  it("accepts a valid CSV file", () => {
    const file = new File(
      ["region,revenue\nNorth,100"],
      "sales.csv",
    );

    expect(
      validateDatasetFile(file),
    ).toBeNull();
  });

  it("accepts uppercase CSV extensions", () => {
    const file = new File(
      ["a,b\n1,2"],
      "SALES.CSV",
    );

    expect(
      validateDatasetFile(file),
    ).toBeNull();
  });

  it("rejects unsupported file extensions", () => {
    const file = new File(
      ["data"],
      "sales.exe",
    );

    expect(
      validateDatasetFile(file),
    ).not.toBeNull();
  });

  it("rejects an empty dataset", () => {
    const file = new File(
      [],
      "sales.csv",
    );

    expect(
      validateDatasetFile(file),
    ).not.toBeNull();
  });

  it("accepts the maximum dataset size", () => {
    const file = new File(
      [new Uint8Array(MAX_DATASET_BYTES)],
      "sales.csv",
    );

    expect(
      validateDatasetFile(file),
    ).toBeNull();
  });

  it("rejects oversized datasets", () => {
    const file = new File(
      [
        new Uint8Array(
          MAX_DATASET_BYTES + 1,
        ),
      ],
      "sales.csv",
    );

    expect(
      validateDatasetFile(file),
    ).not.toBeNull();
  });

  it("rejects excessively long filenames", () => {
    const file = new File(
      ["a,b\n1,2"],
      `${"a".repeat(256)}.csv`,
    );

    expect(
      validateDatasetFile(file),
    ).not.toBeNull();
  });
});

describe("dataset metadata validation", () => {
  it("accepts valid metadata", () => {
    expect(
      isDatasetMetadata(metadata),
    ).toBe(true);
  });

  it("accepts nullable metadata fields", () => {
    expect(
      isDatasetMetadata({
        filename: null,
        rows: null,
        columns: null,
        numeric_columns: null,
        missing_values: null,
      }),
    ).toBe(true);
  });

  it("rejects negative row counts", () => {
    expect(
      isDatasetMetadata({
        ...metadata,
        rows: -1,
      }),
    ).toBe(false);
  });

  it("rejects fractional counts", () => {
    expect(
      isDatasetMetadata({
        ...metadata,
        columns: 1.5,
      }),
    ).toBe(false);
  });

  it("rejects missing metadata fields", () => {
    expect(
      isDatasetMetadata({
        filename: "sales.csv",
      }),
    ).toBe(false);
  });
});

describe("analysis response validation", () => {
  it("accepts a valid text-only response", () => {
    expect(
      isAnalysisResponse(response),
    ).toBe(true);
  });

  it("accepts a response containing metadata", () => {
    expect(
      isAnalysisResponse({
        ...response,
        dataset_metadata: metadata,
      }),
    ).toBe(true);
  });

  it("accepts a chart object", () => {
    expect(
      isAnalysisResponse({
        ...response,
        chart: { data: [] },
      }),
    ).toBe(true);
  });

  it("rejects an empty answer", () => {
    expect(
      isAnalysisResponse({
        ...response,
        answer: "",
      }),
    ).toBe(false);
  });

  it("rejects a non-string answer", () => {
    expect(
      isAnalysisResponse({
        ...response,
        answer: 100,
      }),
    ).toBe(false);
  });

  it("rejects invalid chart values", () => {
    expect(
      isAnalysisResponse({
        ...response,
        chart: [],
      }),
    ).toBe(false);
  });

  it("rejects invalid dataset metadata", () => {
    expect(
      isAnalysisResponse({
        ...response,
        dataset_metadata: {
          rows: -1,
        },
      }),
    ).toBe(false);
  });

  it("rejects null responses", () => {
    expect(
      isAnalysisResponse(null),
    ).toBe(false);
  });
});
