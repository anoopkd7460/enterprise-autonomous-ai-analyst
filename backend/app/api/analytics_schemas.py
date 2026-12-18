"""Request and response contracts for dataset analytics."""

from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    FiniteFloat,
    model_validator,
)

from app.analytics.analytics_limits import (
    DEFAULT_TOP_N,
    MAX_ANALYTICS_COLUMN_LENGTH,
    MAX_ANALYTICS_LABEL_LENGTH,
    MAX_ANALYTICS_POINTS,
    MAX_CORRELATION_COLUMNS,
    MAX_TOP_N,
)


AnalyticsOperation = Literal[
    "group_by",
    "top_n",
    "trend",
    "statistics",
    "correlation",
]

AnalyticsAggregation = Literal[
    "sum",
    "mean",
    "median",
    "min",
    "max",
    "count",
]

AnalyticsFrequency = Literal[
    "month",
    "quarter",
    "year",
]

AnalyticsChartType = Literal[
    "bar",
    "line",
]


class AnalyticsRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    operation: AnalyticsOperation

    group_column: str | None = Field(
        default=None,
        min_length=1,
        max_length=MAX_ANALYTICS_COLUMN_LENGTH,
    )

    metric_column: str | None = Field(
        default=None,
        min_length=1,
        max_length=MAX_ANALYTICS_COLUMN_LENGTH,
    )

    aggregation: AnalyticsAggregation = "sum"

    period_column: str | None = Field(
        default=None,
        min_length=1,
        max_length=MAX_ANALYTICS_COLUMN_LENGTH,
    )

    frequency: AnalyticsFrequency = "month"

    top_n: int = Field(
        default=DEFAULT_TOP_N,
        ge=1,
        le=MAX_TOP_N,
    )

    @model_validator(mode="after")
    def validate_operation(self):

        if self.operation in {
            "group_by",
            "top_n",
        }:

            if not self.group_column:
                raise ValueError(
                    "A grouping column is required."
                )

            if not self.metric_column:
                raise ValueError(
                    "A metric column is required."
                )

            if self.group_column == self.metric_column:
                raise ValueError(
                    "Grouping and metric columns must differ."
                )

            if self.period_column is not None:
                raise ValueError(
                    "A period column is not required for this operation."
                )

        elif self.operation == "trend":

            if not self.period_column:
                raise ValueError(
                    "A period column is required."
                )

            if not self.metric_column:
                raise ValueError(
                    "A metric column is required."
                )

            if self.period_column == self.metric_column:
                raise ValueError(
                    "Period and metric columns must differ."
                )

            if self.group_column is not None:
                raise ValueError(
                    "A grouping column is not required for trend analysis."
                )

        elif self.operation == "statistics":

            if not self.metric_column:
                raise ValueError(
                    "A metric column is required."
                )

            if (
                self.group_column is not None
                or self.period_column is not None
            ):
                raise ValueError(
                    "Grouping and period columns are not required."
                )

        elif self.operation == "correlation":

            if any(
                column is not None
                for column in (
                    self.group_column,
                    self.metric_column,
                    self.period_column,
                )
            ):
                raise ValueError(
                    "Correlation uses eligible numerical columns."
                )

        return self


class AnalyticsObservation(BaseModel):

    label: str = Field(
        min_length=1,
        max_length=MAX_ANALYTICS_LABEL_LENGTH,
    )

    value: FiniteFloat | None


class AnalyticsStatistics(BaseModel):

    column: str

    count: int = Field(ge=0)

    mean: FiniteFloat | None

    median: FiniteFloat | None

    minimum: FiniteFloat | None

    maximum: FiniteFloat | None

    standard_deviation: FiniteFloat | None


class AnalyticsCorrelation(BaseModel):

    columns: list[str] = Field(
        min_length=2,
        max_length=MAX_CORRELATION_COLUMNS,
    )

    values: list[
        list[FiniteFloat | None]
    ] = Field(
        min_length=2,
        max_length=MAX_CORRELATION_COLUMNS,
    )

    @model_validator(mode="after")
    def validate_matrix(self):

        size = len(self.columns)

        if len(set(self.columns)) != size:
            raise ValueError(
                "Correlation columns must be unique."
            )

        if len(self.values) != size:
            raise ValueError(
                "Correlation matrix dimensions are invalid."
            )

        for row in self.values:

            if len(row) != size:
                raise ValueError(
                    "Correlation matrix must be square."
                )

            for value in row:

                if (
                    value is not None
                    and not -1 <= value <= 1
                ):
                    raise ValueError(
                        "Invalid correlation coefficient."
                    )

        return self


class AnalyticsVisualization(BaseModel):

    kind: AnalyticsChartType

    title: str = Field(
        min_length=1,
        max_length=300,
    )

    x_axis_label: str = Field(
        min_length=1,
        max_length=150,
    )

    y_axis_label: str = Field(
        min_length=1,
        max_length=150,
    )

    series_name: str = Field(
        min_length=1,
        max_length=150,
    )

    observations: list[
        AnalyticsObservation
    ] = Field(
        min_length=1,
        max_length=MAX_ANALYTICS_POINTS,
    )


class AnalyticsResponse(BaseModel):

    operation: AnalyticsOperation

    filename: str

    title: str

    total_rows: int = Field(ge=0)

    analyzed_rows: int = Field(ge=0)

    excluded_rows: int = Field(ge=0)

    visualization: AnalyticsVisualization | None = None

    statistics: AnalyticsStatistics | None = None

    correlation: AnalyticsCorrelation | None = None

    warnings: list[str] = Field(
        default_factory=list,
        max_length=20,
    )

    @model_validator(mode="after")
    def validate_response(self):

        if (
            self.analyzed_rows
            + self.excluded_rows
            != self.total_rows
        ):
            raise ValueError(
                "Analytics row counts are inconsistent."
            )

        if self.operation in {
            "group_by",
            "top_n",
            "trend",
        }:

            if (
                self.visualization is None
                or self.statistics is not None
                or self.correlation is not None
            ):
                raise ValueError(
                    "Invalid visualization response."
                )

            expected_kind = (
                "line"
                if self.operation == "trend"
                else "bar"
            )

            if self.visualization.kind != expected_kind:
                raise ValueError(
                    "Invalid visualization type."
                )

        elif self.operation == "statistics":

            if (
                self.statistics is None
                or self.visualization is not None
                or self.correlation is not None
            ):
                raise ValueError(
                    "Invalid statistics response."
                )

        elif self.operation == "correlation":

            if (
                self.correlation is None
                or self.visualization is not None
                or self.statistics is not None
            ):
                raise ValueError(
                    "Invalid correlation response."
                )

        return self
