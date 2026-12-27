import { describe, expect, it } from "vitest";

import {
  decodePlotlyLabels,
} from "@/features/visualizations/lib/plotly-label-decoder";

import {
  MAX_CHART_POINTS,
  MAX_CHART_LABEL_LENGTH,
} from "@/features/visualizations/lib/chart-limits";

describe("Plotly label decoder", () => {
  it("preserves categorical labels", () => {
    expect(
      decodePlotlyLabels(["North", "South", "West"]),
    ).toEqual(["North", "South", "West"]);
  });

  it("preserves chronological labels", () => {
    expect(
      decodePlotlyLabels([
        "2024-01",
        "2024-02",
        "2024-03",
      ]),
    ).toEqual([
      "2024-01",
      "2024-02",
      "2024-03",
    ]);
  });

  it("preserves numeric labels", () => {
    expect(
      decodePlotlyLabels([1, 2, 3]),
    ).toEqual([1, 2, 3]);
  });

  it("preserves mixed label types", () => {
    expect(
      decodePlotlyLabels(["North", 10]),
    ).toEqual(["North", 10]);
  });

  it("preserves Unicode labels", () => {
    expect(
      decodePlotlyLabels(["Revenue 😀", "Revenue €"]),
    ).toEqual(["Revenue 😀", "Revenue €"]);
  });

  it("preserves duplicate labels", () => {
    expect(
      decodePlotlyLabels(["North", "North"]),
    ).toEqual(["North", "North"]);
  });

  it("accepts empty arrays", () => {
    expect(
      decodePlotlyLabels([]),
    ).toEqual([]);
  });

  it("accepts the maximum point count", () => {
    const labels = Array(MAX_CHART_POINTS).fill("North");

    expect(
      decodePlotlyLabels(labels),
    ).toEqual(labels);
  });

  it("rejects excessive point counts", () => {
    expect(
      decodePlotlyLabels(
        Array(MAX_CHART_POINTS + 1).fill("North"),
      ),
    ).toBeNull();
  });

  it("accepts maximum-length Unicode labels", () => {
    const label = "😀".repeat(MAX_CHART_LABEL_LENGTH);

    expect(
      decodePlotlyLabels([label]),
    ).toEqual([label]);
  });

  it("rejects oversized labels", () => {
    expect(
      decodePlotlyLabels([
        "a".repeat(MAX_CHART_LABEL_LENGTH + 1),
      ]),
    ).toBeNull();
  });

  it.each([
    { name: "empty string", value: [""] },
    { name: "blank string", value: ["   "] },
    { name: "control characters", value: ["a\nb"] },
    { name: "null", value: [null] },
    { name: "undefined", value: [undefined] },
    { name: "boolean", value: [true] },
    { name: "object", value: [{}] },
    { name: "nested array", value: [[1]] },
    { name: "NaN", value: [NaN] },
    { name: "Infinity", value: [Infinity] },
  ])(
    "rejects invalid labels: $name",
    ({ value }) => {
      expect(
        decodePlotlyLabels(value),
      ).toBeNull();
    },
  );

  it("decodes binary numeric labels", () => {
    expect(
      decodePlotlyLabels({
        dtype: "i1",
        bdata: "AQID",
      }),
    ).toEqual([1, 2, 3]);
  });

  it("rejects invalid binary label data", () => {
    expect(
      decodePlotlyLabels({
        dtype: "i1",
        bdata: "invalid!",
      }),
    ).toBeNull();
  });

  it("rejects binary non-finite labels", () => {
    const buffer = new ArrayBuffer(8);

    new DataView(buffer)
      .setFloat64(0, NaN, true);

    expect(
      decodePlotlyLabels({
        dtype: "f8",
        bdata: Buffer.from(buffer).toString("base64"),
      }),
    ).toBeNull();
  });

  it("rejects primitive input", () => {
    expect(
      decodePlotlyLabels("North"),
    ).toBeNull();
  });

  it("rejects null input", () => {
    expect(
      decodePlotlyLabels(null),
    ).toBeNull();
  });
});
