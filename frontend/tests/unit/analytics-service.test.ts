import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  AnalyticsConfiguration,
  AnalyticsResponse,
} from "@/types/analytics";

import {
  isAnalyticsConfiguration,
  isAnalyticsResponse,
} from "@/lib/analytics-validation";

import {
  projectAnalyticsResponse,
  toAnalyticsChartModel,
} from "@/lib/analytics-projection";

import {
  apiRequest,
} from "@/services/api-client";

import {
  runDatasetAnalytics,
} from "@/services/analytics-service";

vi.mock(
  "@/services/api-client",
  async (importOriginal) => ({
    ...await importOriginal<
      typeof import("@/services/api-client")
    >(),
    apiRequest: vi.fn(),
  }),
);

const configuration: AnalyticsConfiguration = {
  operation: "group_by",
  group_column: "region",
  metric_column: "revenue",
  aggregation: "sum",
};

function createResponse(): AnalyticsResponse {
  return {
    operation: "group_by",
    filename: "sales.csv",
    title: "Revenue by Region",
    total_rows: 3,
    analyzed_rows: 3,
    excluded_rows: 0,
    visualization: {
      kind: "bar",
      title: "Revenue by Region",
      x_axis_label: "Region",
      y_axis_label: "Revenue",
      series_name: "Revenue",
      observations: [
        { label: "North", value: 300 },
        { label: "South", value: 300 },
      ],
    },
    statistics: null,
    correlation: null,
    warnings: [],
  };
}

function createFile() {
  return new File(
    ["region,revenue\nNorth,100"],
    "sales.csv",
    { type: "text/csv" },
  );
}

beforeEach(() => {
  vi.mocked(apiRequest).mockReset();
});

describe("Analytics configuration", () => {
  it.each([
    configuration,
    {
      ...configuration,
      operation: "top_n",
      top_n: 10,
    },
    {
      operation: "trend",
      period_column: "date",
      metric_column: "revenue",
      frequency: "month",
    },
    {
      operation: "statistics",
      metric_column: "revenue",
    },
    {
      operation: "correlation",
    },
  ])("accepts supported configuration %j", (value) => {
    expect(isAnalyticsConfiguration(value)).toBe(true);
  });

  it.each([
    null,
    {},
    { operation: "execute_python" },
    { operation: "group_by" },
    {
      ...configuration,
      metric_column: "region",
    },
    {
      ...configuration,
      aggregation: "invalid",
    },
    {
      ...configuration,
      operation: "top_n",
      top_n: 101,
    },
    {
      ...configuration,
      operation: "top_n",
      top_n: 1.5,
    },
    {
      ...configuration,
      role: "admin",
    },
    {
      operation: "trend",
      metric_column: "revenue",
    },
    {
      operation: "correlation",
      metric_column: "revenue",
    },
  ])("rejects invalid configuration %j", (value) => {
    expect(isAnalyticsConfiguration(value)).toBe(false);
  });
});

describe("Analytics response validation", () => {
  it("accepts a valid visualization", () => {
    expect(isAnalyticsResponse(createResponse())).toBe(true);
  });

  it("rejects inconsistent row counts", () => {
    expect(isAnalyticsResponse({
      ...createResponse(),
      excluded_rows: 1,
    })).toBe(false);
  });

  it("rejects non-finite chart values", () => {
    const response = createResponse();

    response.visualization!.observations[0].value = Infinity;

    expect(isAnalyticsResponse(response)).toBe(false);
  });

  it("rejects duplicate chart labels", () => {
    const response = createResponse();

    response.visualization!.observations[1].label = "North";

    expect(isAnalyticsResponse(response)).toBe(false);
  });

  it("rejects an incorrect visualization type", () => {
    const response = createResponse();

    response.visualization!.kind = "line";

    expect(isAnalyticsResponse(response)).toBe(false);
  });

  it("preserves missing trend observations", () => {
    const response = createResponse();

    response.operation = "trend";
    response.visualization!.kind = "line";
    response.visualization!.observations[1].value = null;

    expect(isAnalyticsResponse(response)).toBe(true);
  });

  it("accepts descriptive statistics", () => {
    expect(isAnalyticsResponse({
      ...createResponse(),
      operation: "statistics",
      visualization: null,
      statistics: {
        column: "revenue",
        count: 3,
        mean: 200,
        median: 200,
        minimum: 100,
        maximum: 300,
        standard_deviation: 100,
      },
    })).toBe(true);
  });

  it("accepts undefined correlations as null", () => {
    expect(isAnalyticsResponse({
      ...createResponse(),
      operation: "correlation",
      visualization: null,
      correlation: {
        columns: ["revenue", "constant"],
        values: [
          [1, null],
          [null, null],
        ],
      },
    })).toBe(true);
  });

  it("rejects malformed correlation matrices", () => {
    expect(isAnalyticsResponse({
      ...createResponse(),
      operation: "correlation",
      visualization: null,
      correlation: {
        columns: ["revenue", "profit"],
        values: [[1, 0.8]],
      },
    })).toBe(false);
  });
});

describe("Analytics projection", () => {
  it("removes unexpected response metadata", () => {
    const response = createResponse();

    const projected = projectAnalyticsResponse({
      ...response,
      access_token: "private-token",
      visualization: {
        ...response.visualization!,
        internal_path: "/private/data",
      },
    } as AnalyticsResponse);

    expect(projected).toEqual(response);
  });

  it("converts normalized visualization to ChartModel", () => {
    const visualization = createResponse().visualization!;

    expect(toAnalyticsChartModel(visualization)).toEqual({
      kind: "bar",
      title: "Revenue by Region",
      xAxisLabel: "Region",
      yAxisLabel: "Revenue",
      seriesName: "Revenue",
      points: [
        { label: "North", value: 300 },
        { label: "South", value: 300 },
      ],
    });
  });
});

describe("Browser analytics service", () => {
  it("submits a validated multipart request", async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce(
      createResponse(),
    );

    const result = await runDatasetAnalytics({
      file: createFile(),
      configuration,
    });

    expect(result).toEqual(createResponse());

    expect(apiRequest).toHaveBeenCalledWith(
      "/api/analytics",
      {
        method: "POST",
        body: expect.any(FormData),
      },
    );

    const options = vi.mocked(apiRequest).mock.calls[0][1];
    const form = options?.body as FormData;

    expect(form.get("file")).toBeInstanceOf(File);
    expect(JSON.parse(String(
      form.get("configuration"),
    ))).toEqual(configuration);
  });

  it("rejects unsupported file formats", async () => {
    await expect(runDatasetAnalytics({
      file: new File(["data"], "sales.exe"),
      configuration,
    })).rejects.toMatchObject({ status: 400 });

    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("rejects invalid backend responses", async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({});

    await expect(runDatasetAnalytics({
      file: createFile(),
      configuration,
    })).rejects.toMatchObject({ status: 502 });
  });
});
