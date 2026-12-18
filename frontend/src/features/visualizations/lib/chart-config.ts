export const CHART_COLORS = {
  bar: "#4338CA",
  line: "#31877E",
  grid: "#E5E3DD",
  axis: "#71717F",
  reference: "#A1A1AA",
  tooltipBackground: "#FFFFFF",
  tooltipBorder: "#E5E3DD",
  tooltipText: "#20212B",
} as const;

export const CHART_HEIGHT = 340;

export const CHART_MARGIN = {
  top: 20,
  right: 24,
  bottom: 24,
  left: 12,
} as const;

export const CHART_AXIS_STYLE = {
  fontSize: 11,
  fill: CHART_COLORS.axis,
} as const;

export const CHART_TOOLTIP_STYLE = {
  backgroundColor: CHART_COLORS.tooltipBackground,
  border: `1px solid ${CHART_COLORS.tooltipBorder}`,
  borderRadius: "12px",
  color: CHART_COLORS.tooltipText,
  fontSize: "12px",
  boxShadow: "0 8px 24px rgba(32, 33, 43, 0.08)",
} as const;
