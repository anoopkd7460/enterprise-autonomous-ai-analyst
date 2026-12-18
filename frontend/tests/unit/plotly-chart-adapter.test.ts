import {
  describe,
  expect,
  it,
} from "vitest";

import {
  readFileSync,
} from "node:fs";

import {
  adaptPlotlyChart,
} from "@/features/visualizations/lib/plotly-chart-adapter";

import {
  MAX_CHART_POINTS,
  MAX_CHART_TITLE_LENGTH,
  MAX_AXIS_LABEL_LENGTH,
  MAX_SERIES_NAME_LENGTH,
} from "@/features/visualizations/lib/chart-limits";

function createBarChart() {
  return {
    data: [
      {
        type: "bar",
        orientation: "v",
        x: ["North", "South", "West"],
        y: [50000, 30000, 40000],
        name: "Revenue",
      },
    ],
    layout: {
      title: {
        text: "Revenue by Region",
      },
      xaxis: {
        title: {
          text: "Region",
        },
      },
      yaxis: {
        title: {
          text: "Revenue",
        },
      },
    },
  };
}

function createLineChart() {
  return {
    data: [
      {
        type: "scatter",
        mode: "lines+markers",
        x: [
          "2024-01",
          "2024-02",
          "2024-03",
        ],
        y: [1000, 1500, 2000],
      },
    ],
    layout: {
      title: {
        text: "Revenue Trend",
      },
      xaxis: {
        title: {
          text: "Period",
        },
      },
      yaxis: {
        title: {
          text: "Revenue",
        },
      },
    },
  };
}

describe("Plotly chart adaptation", () => {
  it("adapts a vertical bar chart", () => {
    expect(
      adaptPlotlyChart(createBarChart()),
    ).toEqual({
      status: "ready",
      chart: {
        kind: "bar",
        title: "Revenue by Region",
        xAxisLabel: "Region",
        yAxisLabel: "Revenue",
        seriesName: "Revenue",
        points: [
          { label: "North", value: 50000 },
          { label: "South", value: 30000 },
          { label: "West", value: 40000 },
        ],
      },
    });
  });

  it("adapts a line chart with markers", () => {
    expect(
      adaptPlotlyChart(createLineChart()),
    ).toEqual({
      status: "ready",
      chart: {
        kind: "line",
        title: "Revenue Trend",
        xAxisLabel: "Period",
        yAxisLabel: "Revenue",
        seriesName: "Revenue",
        points: [
          { label: "2024-01", value: 1000 },
          { label: "2024-02", value: 1500 },
          { label: "2024-03", value: 2000 },
        ],
      },
    });
  });

  it.each(["lines", "markers+lines"])(
    "supports line mode %s",
    (mode) => {
      const payload = createLineChart();

      payload.data[0].mode = mode;

      expect(
        adaptPlotlyChart(payload).status,
      ).toBe("ready");
    },
  );

  it("supports the default bar orientation", () => {
    const payload = createBarChart();

    const trace = {
      type: "bar",
      x: ["North"],
      y: [1000],
    };

    expect(
      adaptPlotlyChart({
        ...payload,
        data: [trace],
      }).status,
    ).toBe("ready");
  });

  it("decodes binary numeric observations", () => {
    const payload = createBarChart();

    const result = adaptPlotlyChart({
      ...payload,
      data: [{
        ...payload.data[0],
        y: {
          dtype: "i1",
          bdata: "AQID",
        },
      }],
    });

    expect(result).toMatchObject({
      status: "ready",
      chart: {
        points: [
          { label: "North", value: 1 },
          { label: "South", value: 2 },
          { label: "West", value: 3 },
        ],
      },
    });
  });

  it("decodes binary numeric labels", () => {
    const payload = createBarChart();

    const result = adaptPlotlyChart({
      ...payload,
      data: [{
        ...payload.data[0],
        x: {
          dtype: "i1",
          bdata: "AQID",
        },
      }],
    });

    expect(result).toMatchObject({
      status: "ready",
      chart: {
        points: [
          { label: 1, value: 50000 },
          { label: 2, value: 30000 },
          { label: 3, value: 40000 },
        ],
      },
    });
  });

  it("preserves missing numeric observations", () => {
    const payload = createBarChart();

    const result = adaptPlotlyChart({
      ...payload,
      data: [{
        ...payload.data[0],
        y: [100, null, 300],
      }],
    });

    expect(result).toMatchObject({
      status: "ready",
      chart: {
        points: [
          { label: "North", value: 100 },
          { label: "South", value: null },
          { label: "West", value: 300 },
        ],
      },
    });
  });

  it("preserves negative and zero observations", () => {
    const payload = createBarChart();

    payload.data[0].y = [-100, 0, 300];

    expect(
      adaptPlotlyChart(payload),
    ).toMatchObject({
      status: "ready",
      chart: {
        points: [
          { label: "North", value: -100 },
          { label: "South", value: 0 },
          { label: "West", value: 300 },
        ],
      },
    });
  });

  it("preserves the original point order", () => {
    const payload = createBarChart();

    payload.data[0].x = [
      "West",
      "North",
      "South",
    ];

    expect(
      adaptPlotlyChart(payload),
    ).toMatchObject({
      status: "ready",
      chart: {
        points: [
          { label: "West", value: 50000 },
          { label: "North", value: 30000 },
          { label: "South", value: 40000 },
        ],
      },
    });
  });

  it("uses safe defaults for missing metadata", () => {
    expect(
      adaptPlotlyChart({
        data: [{
          type: "bar",
          x: ["North"],
          y: [1000],
        }],
      }),
    ).toMatchObject({
      status: "ready",
      chart: {
        title: "Business comparison",
        xAxisLabel: "Category",
        yAxisLabel: "Value",
        seriesName: "Value",
      },
    });
  });

  it("accepts plain string titles", () => {
    const payload = createBarChart();

    expect(
      adaptPlotlyChart({
        ...payload,
        layout: {
          title: "Revenue",
          xaxis: {
            title: "Region",
          },
          yaxis: {
            title: "Sales",
          },
        },
      }),
    ).toMatchObject({
      status: "ready",
      chart: {
        title: "Revenue",
        xAxisLabel: "Region",
        yAxisLabel: "Sales",
      },
    });
  });

  it("uses the metric label for an empty series name", () => {
    const payload = createBarChart();

    payload.data[0].name = "";

    expect(
      adaptPlotlyChart(payload),
    ).toMatchObject({
      status: "ready",
      chart: {
        seriesName: "Revenue",
      },
    });
  });

  it("bounds chart metadata lengths", () => {
    const payload = createBarChart();

    payload.layout.title.text =
      "a".repeat(MAX_CHART_TITLE_LENGTH + 100);

    payload.layout.xaxis.title.text =
      "b".repeat(MAX_AXIS_LABEL_LENGTH + 100);

    payload.data[0].name =
      "c".repeat(MAX_SERIES_NAME_LENGTH + 100);

    const result = adaptPlotlyChart(payload);

    if (result.status !== "ready") {
      throw new Error("Expected valid chart.");
    }

    expect(result.chart.title)
      .toHaveLength(MAX_CHART_TITLE_LENGTH);

    expect(result.chart.xAxisLabel)
      .toHaveLength(MAX_AXIS_LABEL_LENGTH);

    expect(result.chart.seriesName)
      .toHaveLength(MAX_SERIES_NAME_LENGTH);
  });

  it("normalizes control characters in metadata", () => {
    const payload = createBarChart();

    payload.layout.title.text =
      "Revenue\nby Region";

    expect(
      adaptPlotlyChart(payload),
    ).toMatchObject({
      status: "ready",
      chart: {
        title: "Revenue by Region",
      },
    });
  });

  it("does not expose extra backend metadata", () => {
    const payload = createBarChart();

    const result = adaptPlotlyChart({
      ...payload,
      internal_path: "/private/data",
      data: [{
        ...payload.data[0],
        access_token: "private",
        customdata: ["internal metadata"],
      }],
    });

    expect(result)
      .toEqual(adaptPlotlyChart(payload));
  });

  it("does not mutate the input figure", () => {
    const payload = createBarChart();

    const original = structuredClone(payload);

    adaptPlotlyChart(payload);

    expect(payload).toEqual(original);
  });
});

describe("Empty chart handling", () => {
  it.each([null, undefined])(
    "handles absent chart data %s",
    (value) => {
      expect(
        adaptPlotlyChart(value).status,
      ).toBe("empty");
    },
  );

  it("handles empty trace collections", () => {
    expect(
      adaptPlotlyChart({
        data: [],
      }).status,
    ).toBe("empty");
  });

  it("handles empty observation arrays", () => {
    expect(
      adaptPlotlyChart({
        data: [{
          type: "bar",
          x: [],
          y: [],
        }],
      }).status,
    ).toBe("empty");
  });

  it("handles entirely missing observations", () => {
    expect(
      adaptPlotlyChart({
        data: [{
          type: "bar",
          x: ["North", "South"],
          y: [null, null],
        }],
      }).status,
    ).toBe("empty");
  });
});

describe("Unsupported chart configurations", () => {
  it.each([
    "pie",
    "histogram",
    "box",
    "heatmap",
    "scattergl",
  ])(
    "rejects unsupported trace type %s",
    (type) => {
      const payload = createBarChart();

      payload.data[0].type = type;

      expect(
        adaptPlotlyChart(payload).status,
      ).toBe("unsupported");
    },
  );

  it("rejects marker-only scatter charts", () => {
    const payload = createLineChart();

    payload.data[0].mode = "markers";

    expect(
      adaptPlotlyChart(payload).status,
    ).toBe("unsupported");
  });

  it("rejects horizontal bar charts", () => {
    const payload = createBarChart();

    payload.data[0].orientation = "h";

    expect(
      adaptPlotlyChart(payload).status,
    ).toBe("unsupported");
  });

  it("rejects multiple traces", () => {
    const payload = createBarChart();

    payload.data.push({
      ...payload.data[0],
    });

    expect(
      adaptPlotlyChart(payload).status,
    ).toBe("unsupported");
  });

  it("rejects hidden traces", () => {
    const payload = createBarChart();

    expect(
      adaptPlotlyChart({
        ...payload,
        data: [{
          ...payload.data[0],
          visible: false,
        }],
      }).status,
    ).toBe("unsupported");
  });

  it("rejects legend-only traces", () => {
    const payload = createBarChart();

    expect(
      adaptPlotlyChart({
        ...payload,
        data: [{
          ...payload.data[0],
          visible: "legendonly",
        }],
      }).status,
    ).toBe("unsupported");
  });

  it("rejects secondary axes", () => {
    const payload = createBarChart();

    expect(
      adaptPlotlyChart({
        ...payload,
        data: [{
          ...payload.data[0],
          yaxis: "y2",
        }],
      }).status,
    ).toBe("unsupported");
  });

  it("rejects logarithmic axes", () => {
    const payload = createBarChart();

    expect(
      adaptPlotlyChart({
        ...payload,
        layout: {
          ...payload.layout,
          yaxis: {
            ...payload.layout.yaxis,
            type: "log",
          },
        },
      }).status,
    ).toBe("unsupported");
  });
});

describe("Invalid chart payloads", () => {
  it.each([
    { name: "primitive", value: 10 },
    { name: "array", value: [] },
    { name: "missing data", value: {} },
    { name: "invalid data", value: { data: "invalid" } },
    { name: "invalid trace", value: { data: [null] } },
  ])(
    "rejects malformed chart: $name",
    ({ value }) => {
      expect(
        adaptPlotlyChart(value).status,
      ).toBe("invalid");
    },
  );

  it("rejects invalid chart layout", () => {
    expect(
      adaptPlotlyChart({
        ...createBarChart(),
        layout: "invalid",
      }).status,
    ).toBe("invalid");
  });

  it("rejects mismatched observation counts", () => {
    const payload = createBarChart();

    payload.data[0].y = [100, 200];

    expect(
      adaptPlotlyChart(payload).status,
    ).toBe("invalid");
  });

  it("rejects missing labels", () => {
    expect(
      adaptPlotlyChart({
        data: [{
          type: "bar",
          y: [100],
        }],
      }).status,
    ).toBe("invalid");
  });

  it("rejects missing observations", () => {
    expect(
      adaptPlotlyChart({
        data: [{
          type: "bar",
          x: ["North"],
        }],
      }).status,
    ).toBe("invalid");
  });

  it("rejects invalid label objects", () => {
    expect(
      adaptPlotlyChart({
        data: [{
          type: "bar",
          x: [{ label: "North" }],
          y: [100],
        }],
      }).status,
    ).toBe("invalid");
  });

  it("rejects string-valued numerical data", () => {
    expect(
      adaptPlotlyChart({
        data: [{
          type: "bar",
          x: ["North"],
          y: ["100"],
        }],
      }).status,
    ).toBe("invalid");
  });

  it("rejects malformed encoded observations", () => {
    expect(
      adaptPlotlyChart({
        data: [{
          type: "bar",
          x: ["North"],
          y: {
            dtype: "i1",
            bdata: "invalid!",
          },
        }],
      }).status,
    ).toBe("invalid");
  });

  it("rejects charts exceeding the point limit", () => {
    expect(
      adaptPlotlyChart({
        data: [{
          type: "bar",
          x: Array(MAX_CHART_POINTS + 1)
            .fill("North"),
          y: Array(MAX_CHART_POINTS + 1)
            .fill(100),
        }],
      }).status,
    ).toBe("invalid");
  });
});

describe("Actual backend Plotly compatibility", () => {
  it("adapts the backend-generated regional revenue chart", () => {
    const figure = JSON.parse(
      readFileSync(
        new URL(
          "../fixtures/plotly/regional-revenue.json",
          import.meta.url,
        ),
        "utf-8",
      ),
    );

    expect(
      adaptPlotlyChart(figure),
    ).toMatchObject({
      status: "ready",
      chart: {
        kind: "bar",
        title: "Revenue by Region",
        xAxisLabel: "region",
        yAxisLabel: "revenue",
        points: [
          { label: "North", value: 50000 },
          { label: "South", value: 30000 },
          { label: "West", value: 40000 },
          { label: "East", value: 20000 },
        ],
      },
    });
  });

  it("adapts the backend-generated revenue trend chart", () => {
    const figure = JSON.parse(
      readFileSync(
        new URL(
          "../fixtures/plotly/revenue-trend.json",
          import.meta.url,
        ),
        "utf-8",
      ),
    );

    expect(
      adaptPlotlyChart(figure),
    ).toMatchObject({
      status: "ready",
      chart: {
        kind: "line",
        title: "Monthly Revenue Trend",
        xAxisLabel: "period",
        yAxisLabel: "revenue",
        points: [
          { label: "2024-01", value: 15000.25 },
          { label: "2024-02", value: 17500.5 },
          { label: "2024-03", value: 16000.75 },
          { label: "2024-04", value: 21000.25 },
        ],
      },
    });
  });
});
