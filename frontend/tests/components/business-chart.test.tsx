// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { readFileSync } from "node:fs";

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

import type { ChartModel } from "@/types/chart";

vi.mock(
  "@/features/visualizations/components/business-bar-chart",
  () => ({
    BusinessBarChart: ({
      chart,
    }: {
      chart: ChartModel;
    }) => (
      <div
        role="group"
        aria-label="Bar chart renderer"
      >
        {chart.points.length} bar observations
      </div>
    ),
  }),
);

vi.mock(
  "@/features/visualizations/components/business-line-chart",
  () => ({
    BusinessLineChart: ({
      chart,
    }: {
      chart: ChartModel;
    }) => (
      <div
        role="group"
        aria-label="Line chart renderer"
      >
        {chart.points.length} line observations
      </div>
    ),
  }),
);

import {
  BusinessChart,
} from "@/features/visualizations/components/business-chart";

afterEach(cleanup);

function createBarFigure() {
  return {
    data: [{
      type: "bar",
      x: ["North", "South", "West"],
      y: [50000, 30000, 40000],
      name: "Revenue",
    }],
    layout: {
      title: { text: "Revenue by Region" },
      xaxis: { title: { text: "Region" } },
      yaxis: { title: { text: "Revenue" } },
    },
  };
}

function createLineFigure() {
  return {
    data: [{
      type: "scatter",
      mode: "lines+markers",
      x: ["2024-01", "2024-02", "2024-03"],
      y: [1000, 1500, 2000],
    }],
    layout: {
      title: { text: "Revenue Trend" },
      xaxis: { title: { text: "Period" } },
      yaxis: { title: { text: "Revenue" } },
    },
  };
}

describe("BusinessChart", () => {
  it("renders the normalized chart title", () => {
    render(
      <BusinessChart figure={createBarFigure()} />,
    );

    expect(screen.getByRole("heading", {
      name: "Revenue by Region",
    })).toBeInTheDocument();
  });

  it("selects the bar chart renderer", () => {
    render(
      <BusinessChart figure={createBarFigure()} />,
    );

    expect(screen.getByRole("group", {
      name: "Bar chart renderer",
    })).toBeInTheDocument();

    expect(screen.queryByRole("group", {
      name: "Line chart renderer",
    })).not.toBeInTheDocument();
  });

  it("selects the line chart renderer", () => {
    render(
      <BusinessChart figure={createLineFigure()} />,
    );

    expect(screen.getByRole("group", {
      name: "Line chart renderer",
    })).toBeInTheDocument();
  });

  it("shows the normalized observation count", () => {
    render(
      <BusinessChart figure={createBarFigure()} />,
    );

    expect(screen.getByText(
      "3 observations · Revenue",
    )).toBeInTheDocument();
  });

  it("uses chart mode by default", () => {
    render(
      <BusinessChart figure={createBarFigure()} />,
    );

    expect(screen.getByRole("button", {
      name: "Chart",
    })).toHaveAttribute("aria-pressed", "true");

    expect(screen.getByRole("button", {
      name: "Data table",
    })).toHaveAttribute("aria-pressed", "false");
  });

  it("switches from chart mode to table mode", async () => {
    const user = userEvent.setup();

    render(
      <BusinessChart figure={createBarFigure()} />,
    );

    await user.click(screen.getByRole("button", {
      name: "Data table",
    }));

    expect(screen.getByRole("table"))
      .toBeInTheDocument();

    expect(screen.getByText("North"))
      .toBeInTheDocument();

    expect(screen.getByText("50,000"))
      .toBeInTheDocument();

    expect(screen.queryByRole("group", {
      name: "Bar chart renderer",
    })).not.toBeInTheDocument();
  });

  it("switches back to chart mode", async () => {
    const user = userEvent.setup();

    render(
      <BusinessChart figure={createBarFigure()} />,
    );

    await user.click(screen.getByRole("button", {
      name: "Data table",
    }));

    await user.click(screen.getByRole("button", {
      name: "Chart",
    }));

    expect(screen.getByRole("group", {
      name: "Bar chart renderer",
    })).toBeInTheDocument();

    expect(screen.queryByRole("table"))
      .not.toBeInTheDocument();
  });

  it("updates the selected display mode", async () => {
    const user = userEvent.setup();

    render(
      <BusinessChart figure={createBarFigure()} />,
    );

    await user.click(screen.getByRole("button", {
      name: "Data table",
    }));

    expect(screen.getByRole("button", {
      name: "Data table",
    })).toHaveAttribute("aria-pressed", "true");

    expect(screen.getByRole("button", {
      name: "Chart",
    })).toHaveAttribute("aria-pressed", "false");
  });

  it("discloses categorical line spacing", () => {
    render(
      <BusinessChart figure={createLineFigure()} />,
    );

    expect(screen.getByText(
      /Observations are displayed in source order/,
    )).toBeInTheDocument();
  });

  it("does not show line spacing notes for bar charts", () => {
    render(
      <BusinessChart figure={createBarFigure()} />,
    );

    expect(screen.queryByText(
      /Observations are displayed in source order/,
    )).not.toBeInTheDocument();
  });

  it("discloses missing observations", () => {
    const figure = createBarFigure();

    render(
      <BusinessChart figure={{
        ...figure,
        data: [{
          ...figure.data[0],
          y: [50000, null, 40000],
        }],
      }} />,
    );

    expect(screen.getByText(
      /1 missing numerical observations/,
    )).toBeInTheDocument();
  });

  it("does not show a missing-value notice for complete data", () => {
    render(
      <BusinessChart figure={createBarFigure()} />,
    );

    expect(screen.queryByText(
      /Missing values are not treated as zero/,
    )).not.toBeInTheDocument();
  });

  it("handles an absent figure", () => {
    render(<BusinessChart figure={null} />);

    expect(screen.getByText(
      "No visualization available",
    )).toBeInTheDocument();
  });

  it("handles empty figures", () => {
    render(
      <BusinessChart figure={{ data: [] }} />,
    );

    expect(screen.getByText(
      "No visualization available",
    )).toBeInTheDocument();
  });

  it("handles unsupported chart types", () => {
    render(
      <BusinessChart figure={{
        data: [{ type: "pie" }],
      }} />,
    );

    expect(screen.getByText(
      "Visualization not supported",
    )).toBeInTheDocument();
  });

  it("handles malformed figures", () => {
    render(<BusinessChart figure={{}} />);

    expect(screen.getByText(
      "Visualization unavailable",
    )).toBeInTheDocument();
  });

  it("handles entirely missing numerical data", () => {
    render(
      <BusinessChart figure={{
        data: [{
          type: "bar",
          x: ["North", "South"],
          y: [null, null],
        }],
      }} />,
    );

    expect(screen.getByText(
      "No visualization available",
    )).toBeInTheDocument();
  });

  it("updates when a new chart is received", () => {
    const { rerender } = render(
      <BusinessChart figure={createBarFigure()} />,
    );

    rerender(
      <BusinessChart figure={createLineFigure()} />,
    );

    expect(screen.getByRole("heading", {
      name: "Revenue Trend",
    })).toBeInTheDocument();

    expect(screen.getByRole("group", {
      name: "Line chart renderer",
    })).toBeInTheDocument();
  });

  it("handles a valid chart becoming invalid", () => {
    const { rerender } = render(
      <BusinessChart figure={createBarFigure()} />,
    );

    rerender(
      <BusinessChart figure={{ data: "invalid" }} />,
    );

    expect(screen.getByText(
      "Visualization unavailable",
    )).toBeInTheDocument();

    expect(screen.queryByRole("group", {
      name: "Bar chart renderer",
    })).not.toBeInTheDocument();
  });

  it("renders untrusted titles as plain text", () => {
    const figure = createBarFigure();

    const title = "<script>alert(1)</script>";

    figure.layout.title.text = title;

    const { container } = render(
      <BusinessChart figure={figure} />,
    );

    expect(screen.getByRole("heading", {
      name: title,
    })).toBeInTheDocument();

    expect(container.querySelector("script"))
      .toBeNull();
  });

  it("does not display unexpected backend metadata", () => {
    render(
      <BusinessChart figure={{
        ...createBarFigure(),
        access_token: "private-token-value",
      }} />,
    );

    expect(screen.queryByText("private-token-value"))
      .not.toBeInTheDocument();
  });
});

describe("Backend chart fixture integration", () => {
  function readFixture(filename: string) {
    return JSON.parse(
      readFileSync(
        `tests/fixtures/plotly/${filename}`,
        "utf-8",
      ),
    );
  }

  it("renders the actual backend bar chart", async () => {
    const user = userEvent.setup();

    render(
      <BusinessChart
        figure={readFixture("regional-revenue.json")}
      />,
    );

    expect(screen.getByRole("group", {
      name: "Bar chart renderer",
    })).toBeInTheDocument();

    await user.click(screen.getByRole("button", {
      name: "Data table",
    }));

    expect(screen.getByText("50,000"))
      .toBeInTheDocument();

    expect(screen.getByText("East"))
      .toBeInTheDocument();
  });

  it("renders the actual backend line chart", async () => {
    const user = userEvent.setup();

    render(
      <BusinessChart
        figure={readFixture("revenue-trend.json")}
      />,
    );

    expect(screen.getByRole("group", {
      name: "Line chart renderer",
    })).toBeInTheDocument();

    await user.click(screen.getByRole("button", {
      name: "Data table",
    }));

    expect(screen.getByText("15,000.25"))
      .toBeInTheDocument();

    expect(screen.getByText("2024-04"))
      .toBeInTheDocument();
  });
});
