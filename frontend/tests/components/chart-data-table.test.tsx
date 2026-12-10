// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  afterEach,
  describe,
  expect,
  it,
} from "vitest";

import {
  cleanup,
  render,
  screen,
  within,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import {
  ChartDataTable,
} from "@/features/visualizations/components/chart-data-table";

import type { ChartModel } from "@/types/chart";

afterEach(cleanup);

function createChart(
  count = 4,
): ChartModel {
  return {
    kind: "bar",
    title: "Revenue by Region",
    xAxisLabel: "Region",
    yAxisLabel: "Revenue",
    seriesName: "Revenue",
    points: Array.from(
      { length: count },
      (_, index) => ({
        label: `Region ${index + 1}`,
        value: (index + 1) * 1000,
      }),
    ),
  };
}

describe("ChartDataTable", () => {
  it("renders an accessible table", () => {
    render(
      <ChartDataTable chart={createChart()} />,
    );

    expect(screen.getByRole("table", {
      name: "Numerical observations for Revenue by Region",
    })).toBeInTheDocument();
  });

  it("renders the category and metric headings", () => {
    render(
      <ChartDataTable chart={createChart()} />,
    );

    expect(screen.getByRole("columnheader", {
      name: "Region",
    })).toBeInTheDocument();

    expect(screen.getByRole("columnheader", {
      name: "Revenue",
    })).toBeInTheDocument();
  });

  it("displays the original observations", () => {
    render(
      <ChartDataTable chart={createChart()} />,
    );

    expect(screen.getByText("Region 1"))
      .toBeInTheDocument();

    expect(screen.getByText("4,000"))
      .toBeInTheDocument();
  });

  it("displays missing values without converting them to zero", () => {
    const chart = createChart();

    chart.points[0].value = null;

    render(<ChartDataTable chart={chart} />);

    expect(screen.getByText("Not available"))
      .toBeInTheDocument();
  });

  it("preserves zero and negative values", () => {
    const chart = createChart();

    chart.points[0].value = 0;
    chart.points[1].value = -500;

    render(<ChartDataTable chart={chart} />);

    expect(screen.getByText("0"))
      .toBeInTheDocument();

    expect(screen.getByText("-500"))
      .toBeInTheDocument();
  });

  it("preserves decimal values", () => {
    const chart = createChart();

    chart.points[0].value = 1000.125;

    render(<ChartDataTable chart={chart} />);

    expect(screen.getByText("1,000.125"))
      .toBeInTheDocument();
  });

  it("handles empty charts", () => {
    render(
      <ChartDataTable chart={createChart(0)} />,
    );

    expect(screen.getByText(
      "No observations available.",
    )).toBeInTheDocument();

    expect(screen.getByText(
      "Showing 0–0 of 0 observations",
    )).toBeInTheDocument();
  });

  it("does not paginate small charts", () => {
    render(
      <ChartDataTable chart={createChart(4)} />,
    );

    expect(screen.queryByRole("button", {
      name: "Next chart data page",
    })).not.toBeInTheDocument();
  });

  it("does not paginate exactly twenty observations", () => {
    render(
      <ChartDataTable chart={createChart(20)} />,
    );

    expect(screen.queryByRole("button", {
      name: "Next chart data page",
    })).not.toBeInTheDocument();
  });

  it("limits the visible page to twenty observations", () => {
    render(
      <ChartDataTable chart={createChart(45)} />,
    );

    const table = screen.getByRole("table");

    expect(within(table).getAllByRole("row"))
      .toHaveLength(21);

    expect(screen.queryByText("Region 21"))
      .not.toBeInTheDocument();

    expect(screen.getByText(
      "Showing 1–20 of 45 observations",
    )).toBeInTheDocument();
  });

  it("disables previous navigation on the first page", () => {
    render(
      <ChartDataTable chart={createChart(45)} />,
    );

    expect(screen.getByRole("button", {
      name: "Previous chart data page",
    })).toBeDisabled();
  });

  it("navigates to the next page", async () => {
    const user = userEvent.setup();

    render(
      <ChartDataTable chart={createChart(45)} />,
    );

    await user.click(screen.getByRole("button", {
      name: "Next chart data page",
    }));

    expect(screen.getByText("Region 21"))
      .toBeInTheDocument();

    expect(screen.queryByText("Region 1"))
      .not.toBeInTheDocument();

    expect(screen.getByText(
      "Showing 21–40 of 45 observations",
    )).toBeInTheDocument();
  });

  it("navigates back to the previous page", async () => {
    const user = userEvent.setup();

    render(
      <ChartDataTable chart={createChart(45)} />,
    );

    await user.click(screen.getByRole("button", {
      name: "Next chart data page",
    }));

    await user.click(screen.getByRole("button", {
      name: "Previous chart data page",
    }));

    expect(screen.getByText("Region 1"))
      .toBeInTheDocument();
  });

  it("handles the final partial page", async () => {
    const user = userEvent.setup();

    render(
      <ChartDataTable chart={createChart(45)} />,
    );

    const next = screen.getByRole("button", {
      name: "Next chart data page",
    });

    await user.click(next);
    await user.click(next);

    expect(screen.getByText(
      "Showing 41–45 of 45 observations",
    )).toBeInTheDocument();

    expect(next).toBeDisabled();

    expect(within(screen.getByRole("table"))
      .getAllByRole("row")).toHaveLength(6);
  });

  it("clamps the page after the dataset becomes smaller", async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <ChartDataTable chart={createChart(45)} />,
    );

    await user.click(screen.getByRole("button", {
      name: "Next chart data page",
    }));

    rerender(
      <ChartDataTable chart={createChart(4)} />,
    );

    expect(screen.getByText(
      "Showing 1–4 of 4 observations",
    )).toBeInTheDocument();
  });

  it("preserves duplicate category labels", () => {
    const chart = createChart();

    chart.points[0].label = "North";
    chart.points[1].label = "North";

    render(<ChartDataTable chart={chart} />);

    expect(screen.getAllByText("North"))
      .toHaveLength(2);
  });

  it("formats numeric category labels", () => {
    const chart = createChart();

    chart.points[0].label = 12345;

    render(<ChartDataTable chart={chart} />);

    expect(screen.getByText("12,345"))
      .toBeInTheDocument();
  });

  it("renders hostile labels as plain text", () => {
    const chart = createChart();

    const label = '<script>alert(1)</script>';

    chart.points[0].label = label;

    const { container } = render(
      <ChartDataTable chart={chart} />,
    );

    expect(screen.getByText(label))
      .toBeInTheDocument();

    expect(container.querySelector("script"))
      .toBeNull();
  });
});
