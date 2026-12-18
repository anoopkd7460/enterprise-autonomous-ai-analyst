import {
  adaptPlotlyChart,
} from "@/features/visualizations/lib/plotly-chart-adapter";

export function projectAnalysisChart(
  figure: unknown,
): Record<string, unknown> | null {
  if (figure === null) {
    return null;
  }

  const result = adaptPlotlyChart(figure);

  if (result.status === "empty") {
    return {
      data: [],
    };
  }

  if (result.status === "unsupported") {
    return {
      data: [{
        type: "unsupported",
      }],
    };
  }

  if (result.status === "invalid") {
    return {};
  }

  const chart = result.chart;

  return {
    data: [{
      type: chart.kind === "bar"
        ? "bar"
        : "scatter",

      ...(chart.kind === "bar"
        ? { orientation: "v" }
        : { mode: "lines+markers" }),

      name: chart.seriesName,

      x: chart.points.map(
        (point) => point.label,
      ),

      y: chart.points.map(
        (point) => point.value,
      ),
    }],

    layout: {
      title: {
        text: chart.title,
      },

      xaxis: {
        title: {
          text: chart.xAxisLabel,
        },
      },

      yaxis: {
        title: {
          text: chart.yAxisLabel,
        },
      },
    },
  };
}
