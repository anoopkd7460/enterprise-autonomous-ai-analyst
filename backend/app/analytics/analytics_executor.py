"""Deterministic execution of validated dataset analytics."""

import math
import re

import numpy as np
import pandas as pd

from pandas.api.types import (
    is_bool_dtype,
    is_complex_dtype,
    is_datetime64_any_dtype,
    is_numeric_dtype,
)

from app.analytics.analytics_limits import (
    MAX_ANALYTICS_LABEL_LENGTH,
    MAX_ANALYTICS_POINTS,
    MAX_CORRELATION_COLUMNS,
)

from app.api.analytics_schemas import (
    AnalyticsCorrelation,
    AnalyticsObservation,
    AnalyticsRequest,
    AnalyticsResponse,
    AnalyticsStatistics,
    AnalyticsVisualization,
)


class AnalyticsExecutionError(ValueError):
    """An invalid or unsupported analytics operation."""


_CONTROL_CHARACTERS = re.compile(
    r"[\x00-\x1f\x7f]"
)


_FREQUENCIES = {
    "month": "M",
    "quarter": "Q",
    "year": "Y",
}


def _safe_text(
    value: str,
    limit: int,
) -> str:

    text = _CONTROL_CHARACTERS.sub(
        " ",
        value,
    ).strip()

    if not text:
        return "Unnamed"

    if len(text) > limit:
        return text[:limit - 1] + "…"

    return text


def _finite_float(value) -> float | None:

    if pd.isna(value):
        return None

    try:
        number = float(value)

    except (
        TypeError,
        ValueError,
        OverflowError,
    ):
        return None

    return number if math.isfinite(number) else None


def _require_column(
    dataframe: pd.DataFrame,
    column: str | None,
) -> str:

    if column is None or column not in dataframe.columns:

        raise AnalyticsExecutionError(
            "The selected column does not exist."
        )

    return column


def _is_numeric_column(
    series: pd.Series,
) -> bool:

    return (
        is_numeric_dtype(series.dtype)
        and not is_bool_dtype(series.dtype)
        and not is_complex_dtype(series.dtype)
    )


def _numeric_series(
    dataframe: pd.DataFrame,
    column: str,
) -> pd.Series:

    source = dataframe[column]

    if not _is_numeric_column(source):

        raise AnalyticsExecutionError(
            "The selected metric must be a numerical column."
        )

    values = pd.to_numeric(
        source,
        errors="coerce",
    ).astype("float64")

    return values.where(
        np.isfinite(values),
        np.nan,
    )


def _require_observations(
    count: int,
) -> None:

    if count == 0:

        raise AnalyticsExecutionError(
            "No valid observations are available "
            "for the selected analysis."
        )


def _aggregate(
    dataframe: pd.DataFrame,
    aggregation: str,
) -> pd.Series:

    grouped = dataframe.groupby(
        "_category",
        sort=True,
        observed=True,
        dropna=False,
    )["_metric"]

    if aggregation == "sum":

        result = grouped.sum(
            min_count=1,
        )

    elif aggregation == "mean":

        result = grouped.mean()

    elif aggregation == "median":

        result = grouped.median()

    elif aggregation == "min":

        result = grouped.min()

    elif aggregation == "max":

        result = grouped.max()

    elif aggregation == "count":

        result = grouped.count()

    else:

        raise AnalyticsExecutionError(
            "Unsupported aggregation."
        )

    if not np.isfinite(
        result.to_numpy(dtype="float64")
    ).all():

        raise AnalyticsExecutionError(
            "The aggregation produced values "
            "outside the supported numerical range."
        )

    return result


def _create_visualization(
    kind: str,
    title: str,
    category_name: str,
    metric_name: str,
    result: pd.Series,
) -> AnalyticsVisualization:

    if len(result) > MAX_ANALYTICS_POINTS:

        raise AnalyticsExecutionError(
            "The analysis exceeds the maximum number "
            "of chart observations. Choose a lower "
            "cardinality column or use Top N analysis."
        )

    observations = []

    seen_labels = set()

    for label, value in result.items():

        display_label = _safe_text(
            str(label),
            MAX_ANALYTICS_LABEL_LENGTH,
        )

        if display_label in seen_labels:

            raise AnalyticsExecutionError(
                "Some categories cannot be represented "
                "with unique chart labels."
            )

        seen_labels.add(display_label)

        observations.append(
            AnalyticsObservation(
                label=display_label,
                value=_finite_float(value),
            )
        )

    return AnalyticsVisualization(
        kind=kind,
        title=_safe_text(title, 300),
        x_axis_label=_safe_text(
            category_name,
            150,
        ),
        y_axis_label=_safe_text(
            metric_name,
            150,
        ),
        series_name=_safe_text(
            metric_name,
            150,
        ),
        observations=observations,
    )


def _row_warnings(
    excluded_rows: int,
) -> list[str]:

    if excluded_rows == 0:
        return []

    return [
        f"{excluded_rows} rows were excluded "
        "because required values were missing or invalid."
    ]


def _group_analysis(
    dataframe: pd.DataFrame,
    filename: str,
    request: AnalyticsRequest,
) -> AnalyticsResponse:

    group_column = _require_column(
        dataframe,
        request.group_column,
    )

    metric_column = _require_column(
        dataframe,
        request.metric_column,
    )

    if group_column == metric_column:

        raise AnalyticsExecutionError(
            "Grouping and metric columns must differ."
        )

    groups = dataframe[group_column]

    metric = _numeric_series(
        dataframe,
        metric_column,
    )

    valid = (
        groups.notna()
        & metric.notna()
    )

    analyzed_rows = int(valid.sum())

    _require_observations(
        analyzed_rows,
    )

    working = pd.DataFrame({
        "_category": groups[valid].map(str),
        "_metric": metric[valid],
    })

    result = _aggregate(
        working,
        request.aggregation,
    )

    result = result.sort_values(
        ascending=False,
        kind="stable",
    )

    warnings = _row_warnings(
        len(dataframe) - analyzed_rows,
    )

    metric_name = (
        f"{request.aggregation.title()} "
        f"of {metric_column}"
    )

    if request.operation == "top_n":

        total_groups = len(result)

        result = result.head(
            request.top_n,
        )

        title = (
            f"Top {request.top_n} "
            f"{group_column} groups by "
            f"{metric_name}"
        )

        if total_groups > len(result):

            warnings.append(
                f"Showing {len(result)} of "
                f"{total_groups} ranked groups."
            )

    else:

        title = (
            f"{metric_name} by "
            f"{group_column}"
        )

    visualization = _create_visualization(
        kind="bar",
        title=title,
        category_name=group_column,
        metric_name=metric_name,
        result=result,
    )

    return AnalyticsResponse(
        operation=request.operation,
        filename=filename,
        title=visualization.title,
        total_rows=len(dataframe),
        analyzed_rows=analyzed_rows,
        excluded_rows=(
            len(dataframe) - analyzed_rows
        ),
        visualization=visualization,
        warnings=warnings,
    )


def _trend_analysis(
    dataframe: pd.DataFrame,
    filename: str,
    request: AnalyticsRequest,
) -> AnalyticsResponse:

    period_column = _require_column(
        dataframe,
        request.period_column,
    )

    metric_column = _require_column(
        dataframe,
        request.metric_column,
    )

    if period_column == metric_column:

        raise AnalyticsExecutionError(
            "Period and metric columns must differ."
        )

    source = dataframe[period_column]

    if (
        is_numeric_dtype(source.dtype)
        or is_bool_dtype(source.dtype)
    ):

        raise AnalyticsExecutionError(
            "Choose a date or datetime column "
            "for trend analysis."
        )

    if not is_datetime64_any_dtype(
        source.dtype
    ):

        source = source.astype("string")

    dates = pd.to_datetime(
        source,
        errors="coerce",
        format="mixed",
        utc=True,
    )

    dates = dates.dt.tz_convert(None)

    metric = _numeric_series(
        dataframe,
        metric_column,
    )

    valid = (
        dates.notna()
        & metric.notna()
    )

    analyzed_rows = int(valid.sum())

    _require_observations(
        analyzed_rows,
    )

    frequency = _FREQUENCIES[
        request.frequency
    ]

    periods = dates[valid].dt.to_period(
        frequency,
    )

    working = pd.DataFrame({
        "_category": periods,
        "_metric": metric[valid],
    })

    result = _aggregate(
        working,
        request.aggregation,
    ).sort_index()

    if len(result) < 2:

        raise AnalyticsExecutionError(
            "Trend analysis requires at least "
            "two distinct time periods."
        )

    first_period = result.index.min()

    last_period = result.index.max()

    period_count = (
        last_period.ordinal
        - first_period.ordinal
        + 1
    )

    if period_count > MAX_ANALYTICS_POINTS:

        raise AnalyticsExecutionError(
            "The selected time range is too large. "
            "Choose a coarser time frequency."
        )

    full_periods = pd.period_range(
        start=first_period,
        end=last_period,
        freq=frequency,
    )

    result = result.reindex(
        full_periods,
    )

    missing_periods = int(
        result.isna().sum()
    )

    warnings = _row_warnings(
        len(dataframe) - analyzed_rows,
    )

    if missing_periods:

        warnings.append(
            f"{missing_periods} time periods contain "
            "no valid observations and are shown as missing."
        )

    warnings.append(
        "Dates are normalized to UTC before "
        "calendar-period aggregation."
    )

    metric_name = (
        f"{request.aggregation.title()} "
        f"of {metric_column}"
    )

    title = (
        f"{request.frequency.title()}ly trend "
        f"of {metric_name}"
        if request.frequency != "quarter"
        else f"Quarterly trend of {metric_name}"
    )

    visualization = _create_visualization(
        kind="line",
        title=title,
        category_name="Period",
        metric_name=metric_name,
        result=result,
    )

    return AnalyticsResponse(
        operation="trend",
        filename=filename,
        title=visualization.title,
        total_rows=len(dataframe),
        analyzed_rows=analyzed_rows,
        excluded_rows=(
            len(dataframe) - analyzed_rows
        ),
        visualization=visualization,
        warnings=warnings,
    )


def _statistics_analysis(
    dataframe: pd.DataFrame,
    filename: str,
    request: AnalyticsRequest,
) -> AnalyticsResponse:

    metric_column = _require_column(
        dataframe,
        request.metric_column,
    )

    values = _numeric_series(
        dataframe,
        metric_column,
    ).dropna()

    count = len(values)

    _require_observations(count)

    statistics = AnalyticsStatistics(
        column=metric_column,
        count=count,
        mean=_finite_float(
            values.mean()
        ),
        median=_finite_float(
            values.median()
        ),
        minimum=_finite_float(
            values.min()
        ),
        maximum=_finite_float(
            values.max()
        ),
        standard_deviation=_finite_float(
            values.std(ddof=1)
        ),
    )

    warnings = _row_warnings(
        len(dataframe) - count,
    )

    if count < 2:

        warnings.append(
            "Sample standard deviation requires "
            "at least two valid observations."
        )

    elif statistics.standard_deviation is None:

        warnings.append(
            "Standard deviation is outside the "
            "supported numerical range."
        )

    if (
        statistics.mean is None
        or statistics.median is None
    ):

        warnings.append(
            "Some statistics are outside the "
            "supported numerical range."
        )

    return AnalyticsResponse(
        operation="statistics",
        filename=filename,
        title=_safe_text(
            f"Descriptive statistics of {metric_column}",
            300,
        ),
        total_rows=len(dataframe),
        analyzed_rows=count,
        excluded_rows=len(dataframe) - count,
        statistics=statistics,
        warnings=warnings,
    )


def _correlation_analysis(
    dataframe: pd.DataFrame,
    filename: str,
) -> AnalyticsResponse:

    columns = [
        column
        for column in dataframe.columns
        if _is_numeric_column(
            dataframe[column]
        )
    ]

    if len(columns) < 2:

        raise AnalyticsExecutionError(
            "Correlation requires at least "
            "two numerical columns."
        )

    if len(columns) > MAX_CORRELATION_COLUMNS:

        raise AnalyticsExecutionError(
            "The dataset contains too many numerical "
            "columns for correlation analysis."
        )

    numeric = pd.DataFrame({
        column: _numeric_series(
            dataframe,
            column,
        )
        for column in columns
    })

    complete = numeric.dropna(
        axis=0,
        how="any",
    )

    analyzed_rows = len(complete)

    if analyzed_rows < 2:

        raise AnalyticsExecutionError(
            "Correlation requires at least two "
            "complete numerical observations."
        )

    matrix = complete.corr(
        method="pearson",
        min_periods=2,
    )

    values = []

    undefined_count = 0

    for row in matrix.to_numpy():

        result_row = []

        for value in row:

            number = _finite_float(value)

            if number is None:

                undefined_count += 1

                result_row.append(None)

            else:

                result_row.append(
                    max(-1.0, min(1.0, number))
                )

        values.append(result_row)

    warnings = _row_warnings(
        len(dataframe) - analyzed_rows,
    )

    warnings.append(
        "Pearson correlations use complete rows "
        "across all selected numerical columns."
    )

    if undefined_count:

        warnings.append(
            "Some correlations are undefined, "
            "for example when a column is constant."
        )

    return AnalyticsResponse(
        operation="correlation",
        filename=filename,
        title="Pearson correlation matrix",
        total_rows=len(dataframe),
        analyzed_rows=analyzed_rows,
        excluded_rows=(
            len(dataframe) - analyzed_rows
        ),
        correlation=AnalyticsCorrelation(
            columns=columns,
            values=values,
        ),
        warnings=warnings,
    )


def execute_dataset_analytics(
    dataframe: pd.DataFrame,
    filename: str,
    request: AnalyticsRequest,
) -> AnalyticsResponse:
    """Execute an allowlisted analytics operation."""

    if dataframe.empty:

        raise AnalyticsExecutionError(
            "The dataset contains no observations."
        )

    if not dataframe.columns.is_unique:

        raise AnalyticsExecutionError(
            "Dataset column names must be unique."
        )

    if request.operation in {
        "group_by",
        "top_n",
    }:

        return _group_analysis(
            dataframe,
            filename,
            request,
        )

    if request.operation == "trend":

        return _trend_analysis(
            dataframe,
            filename,
            request,
        )

    if request.operation == "statistics":

        return _statistics_analysis(
            dataframe,
            filename,
            request,
        )

    if request.operation == "correlation":

        return _correlation_analysis(
            dataframe,
            filename,
        )

    raise AnalyticsExecutionError(
        "Unsupported analytics operation."
    )
