import type { ChartLabel } from "@/types/chart";

const compactFormatter = new Intl.NumberFormat(
  "en-US",
  {
    notation: "compact",
    maximumFractionDigits: 2,
  },
);

const detailedFormatter = new Intl.NumberFormat(
  "en-US",
  {
    maximumSignificantDigits: 17,
    useGrouping: true,
  },
);

export function formatChartAxisValue(
  value: unknown,
): string {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return "—";
  }

  if (value === 0) {
    return "0";
  }

  if (
    Math.abs(value) < 0.01 ||
    Math.abs(value) >= 1e15
  ) {
    return value.toExponential(2);
  }

  return compactFormatter.format(value);
}

export function formatChartValue(
  value: unknown,
): string {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value)
  ) {
    return "Not available";
  }

  if (value === 0) {
    return "0";
  }

  if (
    Math.abs(value) < 0.000001 ||
    Math.abs(value) >= 1e21
  ) {
    return value.toString();
  }

  return detailedFormatter.format(value);
}

export function formatChartLabel(
  label: unknown,
): string {
  if (typeof label === "number") {
    return formatChartValue(label);
  }

  if (typeof label === "string") {
    return label;
  }

  return "Not available";
}

export function truncateChartLabel(
  label: ChartLabel,
  maximum = 18,
): string {
  const formatted = formatChartLabel(label);

  const characters = Array.from(formatted);

  if (
    !Number.isSafeInteger(maximum) ||
    maximum < 2
  ) {
    return formatted;
  }

  if (characters.length <= maximum) {
    return formatted;
  }

  return (
    characters
      .slice(0, maximum - 1)
      .join("") + "…"
  );
}
