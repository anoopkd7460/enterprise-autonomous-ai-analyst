// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";

import {
  AnalyticsWorkspace,
} from "@/features/analytics/analytics-workspace";

import {
  uploadDatasetForProfiling,
} from "@/services/dataset-service";

import {
  runDatasetAnalytics,
} from "@/services/analytics-service";

import { ApiError } from "@/services/api-client";

import type {
  DatasetProfileResponse,
} from "@/types/dataset";

import type {
  AnalyticsResponse,
} from "@/types/analytics";

vi.mock("@/services/dataset-service", () => ({
  uploadDatasetForProfiling: vi.fn(),
}));

vi.mock("@/services/analytics-service", () => ({
  runDatasetAnalytics: vi.fn(),
}));

vi.mock(
  "@/features/visualizations/components/business-bar-chart",
  () => ({
    BusinessBarChart: () => (
      <div role="group" aria-label="Bar renderer" />
    ),
  }),
);

vi.mock(
  "@/features/visualizations/components/business-line-chart",
  () => ({
    BusinessLineChart: () => (
      <div role="group" aria-label="Line renderer" />
    ),
  }),
);

const profile: DatasetProfileResponse = {
  filename: "sales.csv",
  file_size_bytes: 100,
  summary: {
    rows: 3,
    columns: 4,
    numeric_columns: 2,
    categorical_columns: 2,
    missing_values: 0,
    missing_percentage: 0,
    duplicate_rows: 0,
    completely_empty_columns: 0,
  },
  column_profiles: [
    {
      name: "region",
      dtype: "object",
      category: "categorical",
      non_null_count: 3,
      missing_count: 0,
      missing_percentage: 0,
      unique_count: 2,
    },
    {
      name: "date",
      dtype: "object",
      category: "categorical",
      non_null_count: 3,
      missing_count: 0,
      missing_percentage: 0,
      unique_count: 3,
    },
    ...["revenue", "profit"].map((name) => ({
      name,
      dtype: "int64",
      category: "numeric" as const,
      non_null_count: 3,
      missing_count: 0,
      missing_percentage: 0,
      unique_count: 3,
    })),
  ],
  numeric_summary: [],
  categorical_summary: [],
  preview: {
    columns: ["region", "date", "revenue", "profit"],
    records: [
      ["North", "2024-01-01", 100, 10],
      ["North", "2024-02-01", 200, 20],
      ["South", "2024-03-01", 300, 30],
    ],
    preview_rows: 3,
    truncated: false,
  },
  warnings: [],
};

const result: AnalyticsResponse = {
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

function createFile() {
  return new File(
    ["region,revenue\nNorth,100"],
    "sales.csv",
    { type: "text/csv" },
  );
}

async function profileDataset() {
  fireEvent.change(
    screen.getByLabelText("Select dataset"),
    {
      target: {
        files: [createFile()],
      },
    },
  );

  fireEvent.click(screen.getByRole("button", {
    name: "Profile dataset",
  }));

  const options = await screen.findAllByRole(
    "option",
    { name: "revenue" },
  );

  expect(options.length).toBeGreaterThan(0);
}

function chooseOperation(operation: string) {
  fireEvent.change(
    screen.getByLabelText("Analysis type"),
    { target: { value: operation } },
  );
}

function chooseMetric() {
  fireEvent.change(
    screen.getByLabelText("Metric column"),
    { target: { value: "revenue" } },
  );
}

function chooseGroup() {
  fireEvent.change(
    screen.getByLabelText("Group by column"),
    { target: { value: "region" } },
  );
}

function generate() {
  fireEvent.click(screen.getByRole("button", {
    name: "Generate analysis",
  }));
}

beforeEach(() => {
  vi.mocked(uploadDatasetForProfiling)
    .mockReset()
    .mockResolvedValue(profile);

  vi.mocked(runDatasetAnalytics)
    .mockReset()
    .mockResolvedValue(result);
});

afterEach(cleanup);

describe("AnalyticsWorkspace", () => {
  it("requires a profiled dataset", () => {
    render(<AnalyticsWorkspace />);

    expect(screen.getByRole("button", {
      name: "Generate analysis",
    })).toBeDisabled();
  });

  it("profiles a selected dataset", async () => {
    render(<AnalyticsWorkspace />);

    await profileDataset();

    expect(uploadDatasetForProfiling)
      .toHaveBeenCalledOnce();

    expect(screen.getByLabelText("Metric column"))
      .toBeEnabled();
  });

  it("submits group-by configuration and renders results", async () => {
    render(<AnalyticsWorkspace />);

    await profileDataset();
    chooseMetric();
    chooseGroup();
    generate();

    expect(await screen.findByRole("group", {
      name: "Bar renderer",
    })).toBeInTheDocument();

    expect(runDatasetAnalytics).toHaveBeenCalledWith({
      file: expect.any(File),
      configuration: {
        operation: "group_by",
        metric_column: "revenue",
        group_column: "region",
        aggregation: "sum",
      },
    });
  });

  it("submits Top N configuration", async () => {
    vi.mocked(runDatasetAnalytics)
      .mockResolvedValueOnce({
        ...result,
        operation: "top_n",
      });

    render(<AnalyticsWorkspace />);

    await profileDataset();
    chooseOperation("top_n");
    chooseMetric();
    chooseGroup();

    fireEvent.change(
      screen.getByLabelText("Number of groups"),
      { target: { value: "5" } },
    );

    generate();

    expect(await screen.findByRole("group", {
      name: "Bar renderer",
    })).toBeInTheDocument();

    expect(runDatasetAnalytics).toHaveBeenCalledWith(
      expect.objectContaining({
        configuration: expect.objectContaining({
          operation: "top_n",
          top_n: 5,
        }),
      }),
    );
  });

  it("submits trend configuration and displays a line chart", async () => {
    vi.mocked(runDatasetAnalytics)
      .mockResolvedValueOnce({
        ...result,
        operation: "trend",
        visualization: {
          ...result.visualization!,
          kind: "line",
          observations: [
            { label: "2024-01", value: 100 },
            { label: "2024-02", value: 200 },
          ],
        },
      });

    render(<AnalyticsWorkspace />);

    await profileDataset();
    chooseOperation("trend");
    chooseMetric();

    fireEvent.change(
      screen.getByLabelText("Date column"),
      { target: { value: "date" } },
    );

    generate();

    expect(await screen.findByRole("group", {
      name: "Line renderer",
    })).toBeInTheDocument();

    expect(runDatasetAnalytics).toHaveBeenCalledWith(
      expect.objectContaining({
        configuration: {
          operation: "trend",
          metric_column: "revenue",
          period_column: "date",
          frequency: "month",
          aggregation: "sum",
        },
      }),
    );
  });

  it("renders descriptive statistics", async () => {
    vi.mocked(runDatasetAnalytics)
      .mockResolvedValueOnce({
        ...result,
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
      });

    render(<AnalyticsWorkspace />);

    await profileDataset();
    chooseOperation("statistics");
    chooseMetric();
    generate();

    expect(await screen.findByRole("table", {
      name: "Statistics for revenue",
    })).toBeInTheDocument();
  });

  it("renders a correlation matrix", async () => {
    vi.mocked(runDatasetAnalytics)
      .mockResolvedValueOnce({
        ...result,
        operation: "correlation",
        visualization: null,
        correlation: {
          columns: ["revenue", "profit"],
          values: [[1, 1], [1, 1]],
        },
      });

    render(<AnalyticsWorkspace />);

    await profileDataset();
    chooseOperation("correlation");
    generate();

    expect(await screen.findByRole("table", {
      name: "Pearson correlation coefficients",
    })).toBeInTheDocument();

    expect(runDatasetAnalytics).toHaveBeenCalledWith(
      expect.objectContaining({
        configuration: {
          operation: "correlation",
        },
      }),
    );
  });

  it("clears old results when the configuration changes", async () => {
    render(<AnalyticsWorkspace />);

    await profileDataset();
    chooseMetric();
    chooseGroup();
    generate();

    await screen.findByRole("group", {
      name: "Bar renderer",
    });

    chooseOperation("statistics");

    expect(screen.queryByRole("group", {
      name: "Bar renderer",
    })).not.toBeInTheDocument();
  });

  it("clears old results after dataset removal", async () => {
    render(<AnalyticsWorkspace />);

    await profileDataset();
    chooseMetric();
    chooseGroup();
    generate();

    await screen.findByRole("group", {
      name: "Bar renderer",
    });

    fireEvent.click(screen.getByRole("button", {
      name: "Remove selected file",
    }));

    expect(screen.queryByRole("group", {
      name: "Bar renderer",
    })).not.toBeInTheDocument();

    expect(screen.getByRole("button", {
      name: "Generate analysis",
    })).toBeDisabled();
  });

  it("displays safe analysis errors", async () => {
    vi.mocked(runDatasetAnalytics)
      .mockRejectedValueOnce(
        new ApiError(400, "Invalid date column."),
      );

    render(<AnalyticsWorkspace />);

    await profileDataset();
    chooseOperation("statistics");
    chooseMetric();
    generate();

    expect(await screen.findByRole("alert"))
      .toHaveTextContent("Invalid date column.");
  });
});
