import {
  isRecord,
} from "@/lib/response-validation";

import {
  MAX_CHART_POINTS,
  MAX_CHART_LABEL_LENGTH,
} from "@/features/visualizations/lib/chart-limits";

import {
  decodePlotlyNumericArray,
} from "@/features/visualizations/lib/plotly-array-decoder";

import type {
  ChartLabel,
} from "@/types/chart";

export function decodePlotlyLabels(
  value: unknown,
): ChartLabel[] | null {
  if (Array.isArray(value)) {
    if (value.length > MAX_CHART_POINTS) {
      return null;
    }

    const labels: ChartLabel[] = [];

    for (const item of value) {
      if (typeof item === "string") {
        if (
          item.trim().length === 0 ||
          Array.from(item).length >
            MAX_CHART_LABEL_LENGTH ||
          /[\u0000-\u001f\u007f]/.test(item)
        ) {
          return null;
        }

        labels.push(item);
        continue;
      }

      if (
        typeof item === "number" &&
        Number.isFinite(item)
      ) {
        labels.push(item);
        continue;
      }

      return null;
    }

    return labels;
  }

  if (!isRecord(value)) {
    return null;
  }

  const numericLabels =
    decodePlotlyNumericArray(value);

  if (numericLabels === null) {
    return null;
  }

  const labels: ChartLabel[] = [];

  for (const item of numericLabels) {
    if (item === null) {
      return null;
    }

    labels.push(item);
  }

  return labels;
}
