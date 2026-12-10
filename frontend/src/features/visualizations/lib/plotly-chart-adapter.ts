import {
  isRecord,
} from "@/lib/response-validation";

import {
  MAX_CHART_TITLE_LENGTH,
  MAX_AXIS_LABEL_LENGTH,
  MAX_SERIES_NAME_LENGTH,
} from "@/features/visualizations/lib/chart-limits";

import {
  decodePlotlyLabels,
} from "@/features/visualizations/lib/plotly-label-decoder";

import {
  decodePlotlyNumericArray,
} from "@/features/visualizations/lib/plotly-array-decoder";

import type {
  ChartAdaptationResult,
  ChartKind,
  ChartPoint,
} from "@/types/chart";

function readText(
  value: unknown,
  maximum: number,
  fallback: string,
): string {
  if (typeof value !== "string") {
    return fallback;
  }

  const normalized = value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim();

  if (!normalized) {
    return fallback;
  }

  const characters = Array.from(normalized);

  if (characters.length > maximum) {
    return (
      characters.slice(0, maximum - 1).join("") +
      "…"
    );
  }

  return normalized;
}

function readTitle(
  value: unknown,
  maximum: number,
  fallback: string,
): string {
  if (isRecord(value)) {
    return readText(
      value.text,
      maximum,
      fallback,
    );
  }

  return readText(
    value,
    maximum,
    fallback,
  );
}

function readAxisLabel(
  axis: unknown,
  fallback: string,
): string {
  if (!isRecord(axis)) {
    return fallback;
  }

  return readTitle(
    axis.title,
    MAX_AXIS_LABEL_LENGTH,
    fallback,
  );
}

function detectChartKind(
  trace: Record<string, unknown>,
): ChartKind | null {
  if (trace.type === "bar") {
    if (
      trace.orientation !== undefined &&
      trace.orientation !== "v"
    ) {
      return null;
    }

    return "bar";
  }

  if (trace.type === "scatter") {
    if (
      trace.mode === "lines" ||
      trace.mode === "lines+markers" ||
      trace.mode === "markers+lines"
    ) {
      return "line";
    }
  }

  return null;
}

function hasSupportedAxes(
  trace: Record<string, unknown>,
  layout: Record<string, unknown>,
): boolean {
  if (
    trace.xaxis !== undefined &&
    trace.xaxis !== "x"
  ) {
    return false;
  }

  if (
    trace.yaxis !== undefined &&
    trace.yaxis !== "y"
  ) {
    return false;
  }

  const xaxis = layout.xaxis;
  const yaxis = layout.yaxis;

  if (
    isRecord(xaxis) &&
    xaxis.type !== undefined &&
    xaxis.type !== "-" &&
    xaxis.type !== "category" &&
    xaxis.type !== "linear" &&
    xaxis.type !== "date"
  ) {
    return false;
  }

  if (
    isRecord(yaxis) &&
    yaxis.type !== undefined &&
    yaxis.type !== "-" &&
    yaxis.type !== "linear"
  ) {
    return false;
  }

  return true;
}

function invalidChart(): ChartAdaptationResult {
  return {
    status: "invalid",
    message:
      "The visualization data could not be validated.",
  };
}

function unsupportedChart(): ChartAdaptationResult {
  return {
    status: "unsupported",
    message:
      "This visualization configuration is not supported.",
  };
}

function emptyChart(): ChartAdaptationResult {
  return {
    status: "empty",
    message:
      "No visualization data is available for this analysis.",
  };
}

export function adaptPlotlyChart(
  value: unknown,
): ChartAdaptationResult {
  if (value === null || value === undefined) {
    return emptyChart();
  }

  if (!isRecord(value)) {
    return invalidChart();
  }

  if (!Array.isArray(value.data)) {
    return invalidChart();
  }

  if (value.data.length === 0) {
    return emptyChart();
  }

  if (value.data.length !== 1) {
    return unsupportedChart();
  }

  const trace = value.data[0];

  if (!isRecord(trace)) {
    return invalidChart();
  }

  const kind = detectChartKind(trace);

  if (kind === null) {
    return unsupportedChart();
  }

  if (
    trace.visible === false ||
    trace.visible === "legendonly"
  ) {
    return unsupportedChart();
  }

  if (
    value.layout !== undefined &&
    !isRecord(value.layout)
  ) {
    return invalidChart();
  }

  const layout = isRecord(value.layout)
    ? value.layout
    : {};

  if (!hasSupportedAxes(trace, layout)) {
    return unsupportedChart();
  }

  const labels = decodePlotlyLabels(trace.x);

  const observations =
    decodePlotlyNumericArray(trace.y);

  if (
    labels === null ||
    observations === null
  ) {
    return invalidChart();
  }

  if (labels.length !== observations.length) {
    return invalidChart();
  }

  if (
    labels.length === 0 ||
    observations.every(
      (observation) => observation === null,
    )
  ) {
    return emptyChart();
  }

  const points: ChartPoint[] = labels.map(
    (label, index) => ({
      label,
      value: observations[index],
    }),
  );

  const title = readTitle(
    layout.title,
    MAX_CHART_TITLE_LENGTH,
    kind === "bar"
      ? "Business comparison"
      : "Business trend",
  );

  const xAxisLabel = readAxisLabel(
    layout.xaxis,
    "Category",
  );

  const yAxisLabel = readAxisLabel(
    layout.yaxis,
    "Value",
  );

  const seriesName = readText(
    trace.name,
    MAX_SERIES_NAME_LENGTH,
    yAxisLabel,
  );

  return {
    status: "ready",
    chart: {
      kind,
      title,
      xAxisLabel,
      yAxisLabel,
      seriesName,
      points,
    },
  };
}
