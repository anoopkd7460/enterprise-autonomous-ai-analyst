export const MAX_CHART_POINTS = 5_000;

export const MAX_CHART_LABEL_LENGTH = 250;

export const MAX_CHART_TITLE_LENGTH = 300;

export const MAX_AXIS_LABEL_LENGTH = 150;

export const MAX_SERIES_NAME_LENGTH = 150;

export const MAX_TYPED_ARRAY_BYTES =
  MAX_CHART_POINTS * 8;

export const MAX_BASE64_LENGTH =
  Math.ceil(MAX_TYPED_ARRAY_BYTES / 3) * 4;
