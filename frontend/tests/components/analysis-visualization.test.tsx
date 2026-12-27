// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  cleanup,
  render,
  screen,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import type {
  AnalysisResponse,
} from "@/types/analysis";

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

import {
  AnalysisResults,
} from "@/features/analysis/components/analysis-results";

afterEach(cleanup);

const baseResponse: AnalysisResponse = {
  question: "Analyze revenue",
  answer: "Revenue increased.",
  chart: null,
  dataset_metadata: null,
};

function createBarFigure() {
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

function createLineFigure() {
  return {
    data: [{
      type: "scatter",
      mode: "lines+markers",
      x: ["2024-01", "2024-02"],
      y: [1000, 2000],
    }],
    layout: {
      title: { text: "Revenue Trend" },
    },
  };
}

function renderResult(
  chart: AnalysisResponse["chart"],
) {
  return render(
    <AnalysisResults
      status="success"
      result={{
        ...baseResponse,
        chart,
      }}
      error=""
      onReset={vi.fn()}
    />,
  );
}

describe("Analysis visualization integration", () => {
  it("renders an analysis without a chart", () => {
    renderResult(null);

    expect(screen.getByText(baseResponse.answer))
      .toBeInTheDocument();

    expect(screen.queryByRole("region", {
      name: "Business visualization",
    })).not.toBeInTheDocument();
  });

  it("renders an interactive bar chart container", () => {
    renderResult(createBarFigure());

    expect(screen.getByRole("group", {
      name: "Bar renderer",
    })).toBeInTheDocument();

    expect(screen.getByRole("heading", {
      name: "Revenue by Region",
    })).toBeInTheDocument();
  });

  it("renders an interactive line chart container", () => {
    renderResult(createLineFigure());

    expect(screen.getByRole("group", {
      name: "Line renderer",
    })).toBeInTheDocument();
  });

  it("preserves the business answer alongside the chart", () => {
    renderResult(createBarFigure());

    expect(screen.getByText(baseResponse.answer))
      .toBeInTheDocument();
  });

  it("allows switching to the underlying data table", async () => {
    const user = userEvent.setup();

    renderResult(createBarFigure());

    await user.click(screen.getByRole("button", {
      name: "Data table",
    }));

    expect(screen.getByRole("table"))
      .toBeInTheDocument();

    expect(screen.getByText("North"))
      .toBeInTheDocument();

    expect(screen.getByText("1,000"))
      .toBeInTheDocument();
  });

  it("replaces the old chart placeholder", () => {
    renderResult(createBarFigure());

    expect(screen.queryByText(
      /Interactive chart rendering will be/,
    )).not.toBeInTheDocument();
  });

  it("preserves the answer for unsupported charts", () => {
    renderResult({
      data: [{ type: "pie" }],
    });

    expect(screen.getByText(
      "Visualization not supported",
    )).toBeInTheDocument();

    expect(screen.getByText(baseResponse.answer))
      .toBeInTheDocument();
  });

  it("preserves the answer for malformed charts", () => {
    renderResult({});

    expect(screen.getByText(
      "Visualization unavailable",
    )).toBeInTheDocument();

    expect(screen.getByText(baseResponse.answer))
      .toBeInTheDocument();
  });

  it("handles empty chart data", () => {
    renderResult({ data: [] });

    expect(screen.getByText(
      "No visualization available",
    )).toBeInTheDocument();
  });

  it("does not render previous charts while running", () => {
    render(
      <AnalysisResults
        status="running"
        result={{
          ...baseResponse,
          chart: createBarFigure(),
        }}
        error=""
        onReset={vi.fn()}
      />,
    );

    expect(screen.queryByRole("group", {
      name: "Bar renderer",
    })).not.toBeInTheDocument();

    expect(screen.getByText(
      "Analyzing your question",
    )).toBeInTheDocument();
  });

  it("does not render charts for failed analysis", () => {
    render(
      <AnalysisResults
        status="error"
        result={{
          ...baseResponse,
          chart: createBarFigure(),
        }}
        error="Analysis failed."
        onReset={vi.fn()}
      />,
    );

    expect(screen.queryByRole("group", {
      name: "Bar renderer",
    })).not.toBeInTheDocument();

    expect(screen.getByRole("alert"))
      .toHaveTextContent("Analysis failed.");
  });
});
