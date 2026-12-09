import { describe, expect, it } from "vitest";

import {
  isBoundedString,
} from "@/lib/response-validation";

import {
  isDatasetProfileResponse,
} from "@/lib/dataset-validation";

import {
  createDatasetProfile,
} from "../fixtures/resource-responses";

describe("Unicode response validation", () => {
  it("counts Unicode code points correctly", () => {
    expect(
      isBoundedString("😀".repeat(250), 250),
    ).toBe(true);
  });

  it("rejects Unicode text exceeding the limit", () => {
    expect(
      isBoundedString("😀".repeat(251), 250),
    ).toBe(false);
  });

  it("accepts international dataset preview text", () => {
    const profile = createDatasetProfile();

    profile.preview.records[0][0] =
      "😀".repeat(250);

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(true);
  });

  it("accepts international categorical values", () => {
    const profile = createDatasetProfile();

    profile.categorical_summary[0]
      .top_values[0].value = "😀".repeat(250);

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(true);
  });
});

describe("Dataset statistical consistency", () => {
  it("preserves a valid backend profile", () => {
    expect(
      isDatasetProfileResponse(
        createDatasetProfile(),
      ),
    ).toBe(true);
  });

  it("rejects inconsistent missing totals", () => {
    const profile = createDatasetProfile();

    profile.summary.missing_values = 2;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects inconsistent empty column totals", () => {
    const profile = createDatasetProfile();

    profile.summary.completely_empty_columns = 1;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects inconsistent dataset missing percentages", () => {
    const profile = createDatasetProfile();

    profile.summary.missing_percentage = 25;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects inconsistent column missing percentages", () => {
    const profile = createDatasetProfile();

    profile.column_profiles[1].missing_percentage = 10;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("accepts backend percentage rounding", () => {
    const profile = createDatasetProfile();

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(true);
  });

  it("rejects duplicate numeric summaries", () => {
    const profile = createDatasetProfile();

    profile.summary.numeric_columns = 2;
    profile.summary.categorical_columns = 0;

    profile.numeric_summary.push({
      ...profile.numeric_summary[0],
    });

    profile.categorical_summary = [];

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects duplicate categorical summaries", () => {
    const profile = createDatasetProfile();

    profile.summary.numeric_columns = 0;
    profile.summary.categorical_columns = 2;

    profile.categorical_summary.push({
      ...profile.categorical_summary[0],
    });

    profile.numeric_summary = [];

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects numeric summaries for categorical columns", () => {
    const profile = createDatasetProfile();

    profile.numeric_summary[0].column = "region";

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects categorical summaries for numeric columns", () => {
    const profile = createDatasetProfile();

    profile.categorical_summary[0].column = "revenue";

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects numeric counts exceeding non-null observations", () => {
    const profile = createDatasetProfile();

    profile.numeric_summary[0].count = 3;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects negative standard deviations", () => {
    const profile = createDatasetProfile();

    profile.numeric_summary[0].standard_deviation = -1;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects non-null statistics for zero observations", () => {
    const profile = createDatasetProfile();

    profile.numeric_summary[0].count = 0;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects inverted numeric ranges", () => {
    const profile = createDatasetProfile();

    profile.numeric_summary[0].minimum = 300;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects inconsistent categorical unique counts", () => {
    const profile = createDatasetProfile();

    profile.categorical_summary[0].unique_count = 3;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects missing categorical frequency entries", () => {
    const profile = createDatasetProfile();

    profile.categorical_summary[0].top_values.pop();

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects zero categorical frequency counts", () => {
    const profile = createDatasetProfile();

    profile.categorical_summary[0]
      .top_values[0].count = 0;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects inconsistent categorical percentages", () => {
    const profile = createDatasetProfile();

    profile.categorical_summary[0]
      .top_values[0].percentage = 90;

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects excessive total category frequencies", () => {
    const profile = createDatasetProfile();

    profile.categorical_summary[0].top_values = [
      {
        value: "North",
        count: 3,
        percentage: 100,
      },
      {
        value: "South",
        count: 2,
        percentage: 66.67,
      },
    ];

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("rejects incomplete exhaustive category counts", () => {
    const profile = createDatasetProfile();

    profile.categorical_summary[0].top_values = [
      {
        value: "North",
        count: 1,
        percentage: 33.33,
      },
      {
        value: "South",
        count: 1,
        percentage: 33.33,
      },
    ];

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(false);
  });

  it("accepts equal labels caused by text truncation", () => {
    const profile = createDatasetProfile();

    profile.categorical_summary[0]
      .top_values[0].value = "a".repeat(249) + "…";

    profile.categorical_summary[0]
      .top_values[1].value = "a".repeat(249) + "…";

    expect(
      isDatasetProfileResponse(profile),
    ).toBe(true);
  });
});
