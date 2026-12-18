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
} from "@testing-library/react";

import {
  ChartTooltip,
} from "@/features/visualizations/components/chart-tooltip";

import {
  ChartLegend,
} from "@/features/visualizations/components/chart-legend";

import {
  ChartFallback,
} from "@/features/visualizations/components/chart-fallback";

afterEach(cleanup);

describe("ChartTooltip", () => {
  it("does not display an inactive tooltip", () => {
    const { container } = render(
      <ChartTooltip
        active={false}
        label="North"
        payload={[
          { name: "Revenue", value: 1000 },
        ]}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("does not display missing payloads", () => {
    const { container } = render(
      <ChartTooltip active />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("does not display empty payloads", () => {
    const { container } = render(
      <ChartTooltip active payload={[]} />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("displays the category and numerical value", () => {
    render(
      <ChartTooltip
        active
        label="North"
        payload={[
          { name: "Revenue", value: 50000 },
        ]}
      />,
    );

    expect(screen.getByText("North"))
      .toBeInTheDocument();

    expect(screen.getByText("Revenue"))
      .toBeInTheDocument();

    expect(screen.getByText("50,000"))
      .toBeInTheDocument();
  });

  it("preserves fractional values", () => {
    render(
      <ChartTooltip
        active
        label="North"
        payload={[
          { name: "Revenue", value: 1500.25 },
        ]}
      />,
    );

    expect(screen.getByText("1,500.25"))
      .toBeInTheDocument();
  });

  it("preserves negative values", () => {
    render(
      <ChartTooltip
        active
        label="North"
        payload={[
          { name: "Profit", value: -500 },
        ]}
      />,
    );

    expect(screen.getByText("-500"))
      .toBeInTheDocument();
  });

  it("preserves zero values", () => {
    render(
      <ChartTooltip
        active
        label="North"
        payload={[
          { name: "Revenue", value: 0 },
        ]}
      />,
    );

    expect(screen.getByText("0"))
      .toBeInTheDocument();
  });

  it("identifies missing numerical observations", () => {
    render(
      <ChartTooltip
        active
        label="North"
        payload={[
          { name: "Revenue", value: null },
        ]}
      />,
    );

    expect(screen.getByText("Not available"))
      .toBeInTheDocument();
  });

  it("handles unsupported label types", () => {
    render(
      <ChartTooltip
        active
        label={{ invalid: true }}
        payload={[
          { name: "Revenue", value: 100 },
        ]}
      />,
    );

    expect(screen.getByText("Not available"))
      .toBeInTheDocument();
  });

  it("handles missing series names", () => {
    render(
      <ChartTooltip
        active
        label="North"
        payload={[{ value: 100 }]}
      />,
    );

    expect(screen.getByText("Not available"))
      .toBeInTheDocument();
  });

  it("handles multiple tooltip observations", () => {
    render(
      <ChartTooltip
        active
        label="North"
        payload={[
          { name: "Revenue", value: 1000 },
          { name: "Profit", value: 250 },
        ]}
      />,
    );

    expect(screen.getByText("Revenue"))
      .toBeInTheDocument();

    expect(screen.getByText("Profit"))
      .toBeInTheDocument();

    expect(screen.getByText("1,000"))
      .toBeInTheDocument();

    expect(screen.getByText("250"))
      .toBeInTheDocument();
  });

  it("renders untrusted labels as plain text", () => {
    const label = '<img src=x onerror="alert(1)">';

    const { container } = render(
      <ChartTooltip
        active
        label={label}
        payload={[
          { name: "Revenue", value: 100 },
        ]}
      />,
    );

    expect(screen.getByText(label))
      .toBeInTheDocument();

    expect(container.querySelector("img"))
      .toBeNull();
  });
});

describe("ChartLegend", () => {
  it("renders the bar chart metric", () => {
    render(
      <ChartLegend
        kind="bar"
        seriesName="Revenue"
      />,
    );

    expect(screen.getByRole("group", {
      name: "Chart legend",
    })).toBeInTheDocument();

    expect(screen.getByText("Revenue"))
      .toBeInTheDocument();
  });

  it("renders the line chart metric", () => {
    render(
      <ChartLegend
        kind="line"
        seriesName="Monthly sales"
      />,
    );

    expect(screen.getByText("Monthly sales"))
      .toBeInTheDocument();
  });

  it("uses different colours for chart types", () => {
    const { container, rerender } = render(
      <ChartLegend
        kind="bar"
        seriesName="Revenue"
      />,
    );

    const barColor = container.querySelector(
      '[aria-hidden="true"]',
    )?.getAttribute("style");

    rerender(
      <ChartLegend
        kind="line"
        seriesName="Revenue"
      />,
    );

    const lineColor = container.querySelector(
      '[aria-hidden="true"]',
    )?.getAttribute("style");

    expect(barColor).toBeTruthy();
    expect(lineColor).toBeTruthy();
    expect(barColor).not.toBe(lineColor);
  });
});

describe("ChartFallback", () => {
  it("renders an empty chart message", () => {
    render(
      <ChartFallback
        result={{
          status: "empty",
          message: "No chart was generated.",
        }}
      />,
    );

    expect(screen.getByText(
      "No visualization available",
    )).toBeInTheDocument();

    expect(screen.getByText(
      "No chart was generated.",
    )).toBeInTheDocument();
  });

  it("renders unsupported chart messages", () => {
    render(
      <ChartFallback
        result={{
          status: "unsupported",
          message: "Unsupported configuration.",
        }}
      />,
    );

    expect(screen.getByText(
      "Visualization not supported",
    )).toBeInTheDocument();

    expect(screen.getByText(
      "Your available analysis results remain accessible.",
    )).toBeInTheDocument();
  });

  it("renders invalid chart messages", () => {
    render(
      <ChartFallback
        result={{
          status: "invalid",
          message: "Chart validation failed.",
        }}
      />,
    );

    expect(screen.getByText(
      "Visualization unavailable",
    )).toBeInTheDocument();

    expect(screen.getByRole("status", {
      name: "Visualization status",
    })).toBeInTheDocument();
  });

  it("does not show an error notice for empty charts", () => {
    render(
      <ChartFallback
        result={{
          status: "empty",
          message: "No chart.",
        }}
      />,
    );

    expect(screen.queryByText(
      "Your available analysis results remain accessible.",
    )).not.toBeInTheDocument();
  });
});
