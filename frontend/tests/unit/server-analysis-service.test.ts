import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("server-only", () => ({}));

import {
  backendRequest,
} from "@/lib/server/backend-client";

import {
  executeAnalysis,
} from "@/lib/server/analysis-service";

import {
  adaptPlotlyChart,
} from "@/features/visualizations/lib/plotly-chart-adapter";

vi.mock(
  "@/lib/server/backend-client",
  async (importOriginal) => {
    const original = await importOriginal<
      typeof import("@/lib/server/backend-client")
    >();

    return {
      ...original,
      backendRequest: vi.fn(),
    };
  },
);

const baseResponse = {
  question: "Analyze revenue",
  answer: "Revenue increased.",
  chart: null,
  dataset_metadata: null,
};

function createFigure() {
  return {
    data: [{
      type: "bar",
      x: ["North", "South"],
      y: [1000, 2000],
      name: "Revenue",
    }],
    layout: {
      title: { text: "Revenue by Region" },
    },
  };
}

function mockResponse(value: unknown) {
  vi.mocked(backendRequest)
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify(value),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
          },
        },
      ),
    );
}

function runService() {
  const form = new FormData();

  form.set("question", "Analyze revenue");

  return executeAnalysis(
    "test-session-token",
    form,
  );
}

beforeEach(() => {
  vi.mocked(backendRequest).mockReset();
});

describe("Server analysis service", () => {
  it("preserves a valid business answer", async () => {
    mockResponse(baseResponse);

    expect(await runService())
      .toEqual(baseResponse);
  });

  it("forwards the authorized backend request", async () => {
    mockResponse(baseResponse);

    await runService();

    expect(backendRequest)
      .toHaveBeenCalledWith(
        "/api/v1/analyze",
        expect.objectContaining({
          method: "POST",
          token: "test-session-token",
          body: expect.any(FormData),
          timeoutMs: 120000,
        }),
      );
  });

  it("projects valid chart data", async () => {
    const chart = createFigure();

    mockResponse({
      ...baseResponse,
      chart,
    });

    const result = await runService();

    expect(adaptPlotlyChart(result.chart))
      .toEqual(adaptPlotlyChart(chart));
  });

  it("removes unexpected chart metadata", async () => {
    const chart = createFigure();

    mockResponse({
      ...baseResponse,
      chart: {
        ...chart,
        private_metadata: "private-chart-value",
        data: [{
          ...chart.data[0],
          customdata: ["private-trace-value"],
        }],
      },
    });

    const result = await runService();

    expect(JSON.stringify(result))
      .not.toContain("private-chart-value");

    expect(JSON.stringify(result))
      .not.toContain("private-trace-value");

    expect(adaptPlotlyChart(result.chart))
      .toEqual(adaptPlotlyChart(chart));
  });

  it("removes unexpected response fields", async () => {
    mockResponse({
      ...baseResponse,
      access_token: "private-token",
    });

    const result = await runService();

    expect(result).toEqual(baseResponse);
  });

  it("removes unexpected dataset metadata", async () => {
    mockResponse({
      ...baseResponse,
      dataset_metadata: {
        filename: "sales.csv",
        rows: 10,
        columns: 2,
        numeric_columns: 1,
        missing_values: 0,
        internal_path: "/private/sales.csv",
      },
    });

    const result = await runService();

    expect(result.dataset_metadata).toEqual({
      filename: "sales.csv",
      rows: 10,
      columns: 2,
      numeric_columns: 1,
      missing_values: 0,
    });
  });

  it("preserves the answer for an unsupported chart", async () => {
    mockResponse({
      ...baseResponse,
      chart: {
        data: [{ type: "pie" }],
      },
    });

    const result = await runService();

    expect(result.answer)
      .toBe(baseResponse.answer);

    expect(adaptPlotlyChart(result.chart).status)
      .toBe("unsupported");
  });

  it("preserves the answer for an invalid chart", async () => {
    mockResponse({
      ...baseResponse,
      chart: { data: "invalid" },
    });

    const result = await runService();

    expect(result.answer)
      .toBe(baseResponse.answer);

    expect(adaptPlotlyChart(result.chart).status)
      .toBe("invalid");
  });

  it.each(["invalid", 42, true])(
    "preserves the answer for primitive charts %s",
    async (chart) => {
      mockResponse({
        ...baseResponse,
        chart,
      });

      const result = await runService();

      expect(result.answer)
        .toBe(baseResponse.answer);

      expect(adaptPlotlyChart(result.chart).status)
        .toBe("invalid");
    },
  );

  it("handles an array-shaped chart", async () => {
    mockResponse({
      ...baseResponse,
      chart: [],
    });

    const result = await runService();

    expect(result.answer)
      .toBe(baseResponse.answer);

    expect(adaptPlotlyChart(result.chart).status)
      .toBe("invalid");
  });

  it("preserves empty visualization status", async () => {
    mockResponse({
      ...baseResponse,
      chart: { data: [] },
    });

    const result = await runService();

    expect(adaptPlotlyChart(result.chart).status)
      .toBe("empty");
  });

  it("rejects an invalid business answer", async () => {
    mockResponse({
      ...baseResponse,
      answer: "",
    });

    await expect(runService())
      .rejects.toMatchObject({
        status: 502,
      });
  });

  it("rejects an invalid response structure", async () => {
    mockResponse(null);

    await expect(runService())
      .rejects.toMatchObject({
        status: 502,
      });
  });

  it("rejects invalid JSON responses", async () => {
    vi.mocked(backendRequest)
      .mockResolvedValueOnce(
        new Response(
          "invalid-json",
          { status: 200 },
        ),
      );

    await expect(runService())
      .rejects.toMatchObject({
        status: 502,
      });
  });

  it("preserves safe backend service errors", async () => {
    vi.mocked(backendRequest)
      .mockResolvedValueOnce(
        new Response(
          "private backend error",
          { status: 503 },
        ),
      );

    await expect(runService())
      .rejects.toMatchObject({
        status: 503,
        message:
          "The AI service is temporarily unavailable.",
      });
  });
});
