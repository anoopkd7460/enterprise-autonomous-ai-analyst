"""Shared limits for deterministic dataset analytics."""

MAX_ANALYTICS_POINTS = 5_000

MAX_TOP_N = 100

DEFAULT_TOP_N = 10

MAX_CORRELATION_COLUMNS = 30

MAX_ANALYTICS_LABEL_LENGTH = 250

MAX_ANALYTICS_COLUMN_LENGTH = 255

SUPPORTED_OPERATIONS = frozenset({
    "group_by",
    "top_n",
    "trend",
    "statistics",
    "correlation",
})

SUPPORTED_AGGREGATIONS = frozenset({
    "sum",
    "mean",
    "median",
    "min",
    "max",
    "count",
})

SUPPORTED_FREQUENCIES = frozenset({
    "month",
    "quarter",
    "year",
})
