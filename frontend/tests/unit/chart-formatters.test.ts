import { describe, expect, it } from "vitest";

import {
  formatChartAxisValue,
  formatChartValue,
  formatChartLabel,
  truncateChartLabel,
} from "@/features/visualizations/lib/chart-formatters";

describe("Chart axis formatting", () => {
  it.each([
    [0, "0"],
    [100, "100"],
    [1500, "1.5K"],
    [1500000, "1.5M"],
    [2500000000, "2.5B"],
    [-25000, "-25K"],
    [2.5, "2.5"],
    [0.0001, "1.00e-4"],
    [1e15, "1.00e+15"],
  ])(
    "formats %s as %s",
    (value, expected) => {
      expect(
        formatChartAxisValue(value),
      ).toBe(expected);
    },
  );

  it.each([
    null,
    undefined,
    NaN,
    Infinity,
    -Infinity,
    "100",
    true,
  ])(
    "handles invalid axis value %s",
    (value) => {
      expect(
        formatChartAxisValue(value),
      ).toBe("—");
    },
  );
});

describe("Detailed chart value formatting", () => {
  it.each([
    [0, "0"],
    [1500, "1,500"],
    [1500000, "1,500,000"],
    [1500.25, "1,500.25"],
    [-25000, "-25,000"],
    [0.0000001, "1e-7"],
    [1e21, "1e+21"],
    [123456.789, "123,456.789"],
  ])(
    "formats %s as %s",
    (value, expected) => {
      expect(
        formatChartValue(value),
      ).toBe(expected);
    },
  );

  it.each([
    null,
    undefined,
    NaN,
    Infinity,
    -Infinity,
    "100",
    false,
  ])(
    "handles missing or invalid values %s",
    (value) => {
      expect(
        formatChartValue(value),
      ).toBe("Not available");
    },
  );

  it("preserves decimal information", () => {
    expect(
      formatChartValue(100.123456),
    ).toBe("100.123456");
  });

  it("distinguishes zero from missing data", () => {
    expect(formatChartValue(0)).toBe("0");

    expect(
      formatChartValue(null),
    ).toBe("Not available");
  });
});

describe("Chart label formatting", () => {
  it("preserves categorical labels", () => {
    expect(
      formatChartLabel("North"),
    ).toBe("North");
  });

  it("preserves chronological labels", () => {
    expect(
      formatChartLabel("2024-01"),
    ).toBe("2024-01");
  });

  it("formats numeric labels", () => {
    expect(
      formatChartLabel(1500),
    ).toBe("1,500");
  });

  it("preserves Unicode labels", () => {
    expect(
      formatChartLabel("Revenue 😀"),
    ).toBe("Revenue 😀");
  });
});

describe("Chart label truncation", () => {
  it("preserves short labels", () => {
    expect(
      truncateChartLabel("North"),
    ).toBe("North");
  });

  it("preserves exact-length labels", () => {
    expect(
      truncateChartLabel("North", 5),
    ).toBe("North");
  });

  it("truncates long labels", () => {
    expect(
      truncateChartLabel("North Region", 6),
    ).toBe("North…");
  });

  it("uses the default label limit", () => {
    const label = "a".repeat(30);

    expect(
      truncateChartLabel(label),
    ).toBe("a".repeat(17) + "…");
  });

  it("preserves Unicode character boundaries", () => {
    expect(
      truncateChartLabel("😀😀😀😀", 3),
    ).toBe("😀😀…");
  });

  it("formats numeric labels before truncation", () => {
    expect(
      truncateChartLabel(1500000, 5),
    ).toBe("1,50…");
  });

  it.each([0, 1, -1, NaN, Infinity, 2.5])(
    "handles invalid truncation limit %s",
    (maximum) => {
      expect(
        truncateChartLabel("North", maximum),
      ).toBe("North");
    },
  );
});

describe("Chart label compatibility", () => {
  it.each([
    { name: "undefined", value: undefined },
    { name: "null", value: null },
    { name: "boolean true", value: true },
    { name: "boolean false", value: false },
    { name: "object", value: {} },
    { name: "array", value: ["North", "South"] },
    { name: "NaN", value: NaN },
    { name: "Infinity", value: Infinity },
  ])(
    "handles unsupported label: $name",
    ({ value }) => {
      expect(
        formatChartLabel(value),
      ).toBe("Not available");
    },
  );
});
