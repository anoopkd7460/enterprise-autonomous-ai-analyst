import {
  describe,
  expect,
  it,
} from "vitest";

import {
  readFileSync,
} from "node:fs";

import {
  decodePlotlyNumericArray,
} from "@/features/visualizations/lib/plotly-array-decoder";

import {
  MAX_CHART_POINTS,
} from "@/features/visualizations/lib/chart-limits";

function encode(
  dtype: string,
  bytesPerValue: number,
  values: number[],
  writer: (
    view: DataView,
    offset: number,
    value: number,
  ) => void,
) {
  const buffer = new ArrayBuffer(
    values.length * bytesPerValue,
  );

  const view = new DataView(buffer);

  values.forEach((value, index) => {
    writer(
      view,
      index * bytesPerValue,
      value,
    );
  });

  return {
    dtype,
    bdata: Buffer.from(buffer)
      .toString("base64"),
  };
}

describe("Standard Plotly numeric arrays", () => {
  it("preserves ordinary numeric arrays", () => {
    expect(
      decodePlotlyNumericArray([10, 20, 30]),
    ).toEqual([10, 20, 30]);
  });

  it("preserves negative and fractional values", () => {
    expect(
      decodePlotlyNumericArray([-10, 0, 2.5]),
    ).toEqual([-10, 0, 2.5]);
  });

  it("preserves null observations", () => {
    expect(
      decodePlotlyNumericArray([10, null, 30]),
    ).toEqual([10, null, 30]);
  });

  it("normalizes non-finite observations", () => {
    expect(
      decodePlotlyNumericArray([
        NaN,
        Infinity,
        -Infinity,
      ]),
    ).toEqual([null, null, null]);
  });

  it("accepts an empty array", () => {
    expect(
      decodePlotlyNumericArray([]),
    ).toEqual([]);
  });

  it("accepts the configured point limit", () => {
    const values = Array(MAX_CHART_POINTS)
      .fill(1);

    expect(
      decodePlotlyNumericArray(values),
    ).toEqual(values);
  });

  it("rejects arrays exceeding the point limit", () => {
    expect(
      decodePlotlyNumericArray(
        Array(MAX_CHART_POINTS + 1).fill(1),
      ),
    ).toBeNull();
  });

  it.each([
    { name: "string observation", value: ["10"] },
    { name: "boolean observation", value: [true] },
    { name: "object observation", value: [{}] },
    { name: "nested array", value: [[10]] },
    { name: "undefined observation", value: [undefined] },
  ])(
    "rejects invalid array observations: $name",
    ({ value }) => {
      expect(
        decodePlotlyNumericArray(value),
      ).toBeNull();
    },
  );
});

describe("Plotly binary numeric arrays", () => {
  it("decodes signed 8-bit integers", () => {
    const values = [-128, 0, 127];

    expect(
      decodePlotlyNumericArray(
        encode(
          "i1",
          1,
          values,
          (view, offset, value) =>
            view.setInt8(offset, value),
        ),
      ),
    ).toEqual(values);
  });

  it("decodes unsigned 8-bit integers", () => {
    const values = [0, 128, 255];

    expect(
      decodePlotlyNumericArray(
        encode(
          "u1",
          1,
          values,
          (view, offset, value) =>
            view.setUint8(offset, value),
        ),
      ),
    ).toEqual(values);
  });

  it("decodes signed 16-bit integers", () => {
    const values = [-32768, 1000, 32767];

    expect(
      decodePlotlyNumericArray(
        encode(
          "i2",
          2,
          values,
          (view, offset, value) =>
            view.setInt16(offset, value, true),
        ),
      ),
    ).toEqual(values);
  });

  it("decodes unsigned 16-bit integers", () => {
    const values = [0, 50000, 65535];

    expect(
      decodePlotlyNumericArray(
        encode(
          "u2",
          2,
          values,
          (view, offset, value) =>
            view.setUint16(offset, value, true),
        ),
      ),
    ).toEqual(values);
  });

  it("decodes signed 32-bit integers", () => {
    const values = [
      -2147483648,
      50000,
      2147483647,
    ];

    expect(
      decodePlotlyNumericArray(
        encode(
          "i4",
          4,
          values,
          (view, offset, value) =>
            view.setInt32(offset, value, true),
        ),
      ),
    ).toEqual(values);
  });

  it("decodes unsigned 32-bit integers", () => {
    const values = [0, 3000000000, 4294967295];

    expect(
      decodePlotlyNumericArray(
        encode(
          "u4",
          4,
          values,
          (view, offset, value) =>
            view.setUint32(offset, value, true),
        ),
      ),
    ).toEqual(values);
  });

  it("decodes 32-bit floating-point values", () => {
    const values = [-2.5, 0, 15.25];

    expect(
      decodePlotlyNumericArray(
        encode(
          "f4",
          4,
          values,
          (view, offset, value) =>
            view.setFloat32(offset, value, true),
        ),
      ),
    ).toEqual(values);
  });

  it("decodes 64-bit floating-point values", () => {
    const values = [
      1000.125,
      -500.25,
      123456.789,
    ];

    expect(
      decodePlotlyNumericArray(
        encode(
          "f8",
          8,
          values,
          (view, offset, value) =>
            view.setFloat64(offset, value, true),
        ),
      ),
    ).toEqual(values);
  });

  it("normalizes binary non-finite values", () => {
    expect(
      decodePlotlyNumericArray(
        encode(
          "f8",
          8,
          [NaN, Infinity, -Infinity],
          (view, offset, value) =>
            view.setFloat64(offset, value, true),
        ),
      ),
    ).toEqual([null, null, null]);
  });

  it("accepts a matching one-dimensional shape", () => {
    expect(
      decodePlotlyNumericArray({
        dtype: "i1",
        bdata: "AQID",
        shape: "3",
      }),
    ).toEqual([1, 2, 3]);
  });

  it("rejects mismatched array shapes", () => {
    expect(
      decodePlotlyNumericArray({
        dtype: "i1",
        bdata: "AQID",
        shape: "4",
      }),
    ).toBeNull();
  });

  it("rejects multidimensional arrays", () => {
    expect(
      decodePlotlyNumericArray({
        dtype: "i1",
        bdata: "AQID",
        shape: "1, 3",
      }),
    ).toBeNull();
  });

  it.each([
    "i8",
    "object",
    "__proto__",
    "constructor",
  ])(
    "rejects unsupported dtype %s",
    (dtype) => {
      expect(
        decodePlotlyNumericArray({
          dtype,
          bdata: "AQID",
        }),
      ).toBeNull();
    },
  );

  it("rejects malformed Base64 data", () => {
    expect(
      decodePlotlyNumericArray({
        dtype: "i1",
        bdata: "invalid!",
      }),
    ).toBeNull();
  });

  it("rejects incorrectly aligned binary data", () => {
    expect(
      decodePlotlyNumericArray({
        dtype: "i2",
        bdata: "AQID",
      }),
    ).toBeNull();
  });

  it("rejects missing binary data", () => {
    expect(
      decodePlotlyNumericArray({
        dtype: "i4",
      }),
    ).toBeNull();
  });

  it("rejects empty binary data", () => {
    expect(
      decodePlotlyNumericArray({
        dtype: "i1",
        bdata: "",
      }),
    ).toBeNull();
  });

  it("rejects oversized typed arrays", () => {
    const data = Buffer.alloc(
      MAX_CHART_POINTS + 1,
      1,
    );

    expect(
      decodePlotlyNumericArray({
        dtype: "i1",
        bdata: data.toString("base64"),
      }),
    ).toBeNull();
  });

  it("rejects null input", () => {
    expect(
      decodePlotlyNumericArray(null),
    ).toBeNull();
  });

  it("rejects primitive non-array input", () => {
    expect(
      decodePlotlyNumericArray("invalid"),
    ).toBeNull();
  });
});

describe("Backend-generated Plotly compatibility", () => {
  it("decodes real backend bar chart values", () => {
    const payload = JSON.parse(
      readFileSync(
        new URL(
          "../fixtures/plotly/regional-revenue.json",
          import.meta.url,
        ),
        "utf-8",
      ),
    );

    expect(
      decodePlotlyNumericArray(
        payload.data[0].y,
      ),
    ).toEqual([
      50000,
      30000,
      40000,
      20000,
    ]);
  });

  it("decodes real backend line chart values", () => {
    const payload = JSON.parse(
      readFileSync(
        new URL(
          "../fixtures/plotly/revenue-trend.json",
          import.meta.url,
        ),
        "utf-8",
      ),
    );

    expect(
      decodePlotlyNumericArray(
        payload.data[0].y,
      ),
    ).toEqual([
      15000.25,
      17500.50,
      16000.75,
      21000.25,
    ]);
  });
});
