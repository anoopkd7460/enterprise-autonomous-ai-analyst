import numpy as np
import pandas as pd
import pytest

from pydantic import ValidationError

from app.analytics.analytics_executor import (
    AnalyticsExecutionError,
    execute_dataset_analytics,
)

from app.api.analytics_schemas import AnalyticsRequest


@pytest.fixture
def sales():

    return pd.DataFrame({
        "region": [
            "North", "North",
            "South", "South",
            "West", "West",
        ],
        "revenue": [
            100, 200, 300,
            400, 500, 600,
        ],
        "profit": [
            10, 20, 30,
            40, 50, 60,
        ],
        "date": [
            "2024-01-10",
            "2024-01-20",
            "2024-02-10",
            "2024-02-20",
            "2024-04-10",
            "2024-04-20",
        ],
    })


def execute(dataframe, **configuration):

    return execute_dataset_analytics(
        dataframe=dataframe,
        filename="sales.csv",
        request=AnalyticsRequest(
            **configuration
        ),
    )


def observations(result):

    return {
        point.label: point.value
        for point in
        result.visualization.observations
    }


@pytest.mark.parametrize(
    "aggregation, expected",
    [
        ("sum", 300),
        ("mean", 150),
        ("median", 150),
        ("min", 100),
        ("max", 200),
        ("count", 2),
    ],
)
def test_group_aggregations(
    sales,
    aggregation,
    expected,
):

    result = execute(
        sales,
        operation="group_by",
        group_column="region",
        metric_column="revenue",
        aggregation=aggregation,
    )

    assert observations(result)["North"] == expected
    assert result.analyzed_rows == 6
    assert result.excluded_rows == 0


def test_group_order(sales):

    result = execute(
        sales,
        operation="group_by",
        group_column="region",
        metric_column="revenue",
    )

    assert list(observations(result)) == [
        "West", "South", "North"
    ]

    assert observations(result) == {
        "West": 1100,
        "South": 700,
        "North": 300,
    }


def test_top_n(sales):

    result = execute(
        sales,
        operation="top_n",
        group_column="region",
        metric_column="revenue",
        top_n=2,
    )

    assert list(observations(result)) == [
        "West", "South"
    ]

    assert result.warnings


def test_monthly_trend_preserves_missing_periods(sales):

    result = execute(
        sales,
        operation="trend",
        period_column="date",
        metric_column="revenue",
    )

    assert result.visualization.kind == "line"

    assert observations(result) == {
        "2024-01": 300,
        "2024-02": 700,
        "2024-03": None,
        "2024-04": 1100,
    }


def test_quarterly_trend(sales):

    result = execute(
        sales,
        operation="trend",
        period_column="date",
        metric_column="revenue",
        frequency="quarter",
    )

    assert observations(result) == {
        "2024Q1": 1000,
        "2024Q2": 1100,
    }


def test_yearly_trend(sales):

    sales.loc[4:, "date"] = "2025-01-01"

    result = execute(
        sales,
        operation="trend",
        period_column="date",
        metric_column="revenue",
        frequency="year",
    )

    assert observations(result) == {
        "2024": 1000,
        "2025": 1100,
    }


def test_statistics(sales):

    result = execute(
        sales,
        operation="statistics",
        metric_column="revenue",
    )

    statistics = result.statistics

    assert statistics.count == 6
    assert statistics.mean == 350
    assert statistics.median == 350
    assert statistics.minimum == 100
    assert statistics.maximum == 600

    assert statistics.standard_deviation == pytest.approx(
        187.08286933869707
    )


def test_single_observation_statistics(sales):

    result = execute(
        sales.iloc[:1],
        operation="statistics",
        metric_column="revenue",
    )

    assert result.statistics.count == 1
    assert result.statistics.standard_deviation is None


def test_correlation(sales):

    result = execute(
        sales,
        operation="correlation",
    )

    assert result.correlation.columns == [
        "revenue", "profit"
    ]

    assert result.correlation.values[0][1] == pytest.approx(
        1.0
    )


def test_constant_column_correlation(sales):

    sales["constant"] = 100

    result = execute(
        sales,
        operation="correlation",
    )

    assert result.correlation.values[2][2] is None
    assert result.warnings


def test_correlation_complete_case_rows(sales):

    sales["revenue"] = sales["revenue"].astype(float)

    sales.loc[0, "revenue"] = np.nan

    result = execute(
        sales,
        operation="correlation",
    )

    assert result.analyzed_rows == 5
    assert result.excluded_rows == 1


def test_excludes_missing_and_infinite_values(sales):

    sales["revenue"] = sales["revenue"].astype(float)

    sales.loc[0, "revenue"] = np.nan
    sales.loc[1, "revenue"] = np.inf
    sales.loc[2, "revenue"] = -np.inf

    result = execute(
        sales,
        operation="group_by",
        group_column="region",
        metric_column="revenue",
    )

    assert result.analyzed_rows == 3
    assert result.excluded_rows == 3
    assert "North" not in observations(result)


def test_invalid_dates_are_excluded(sales):

    sales.loc[0, "date"] = "invalid-date"

    result = execute(
        sales,
        operation="trend",
        period_column="date",
        metric_column="revenue",
    )

    assert result.excluded_rows == 1
    assert observations(result)["2024-01"] == 200


@pytest.mark.parametrize(
    "configuration",
    [
        {
            "operation": "statistics",
            "metric_column": "unknown",
        },
        {
            "operation": "statistics",
            "metric_column": "region",
        },
        {
            "operation": "trend",
            "period_column": "revenue",
            "metric_column": "profit",
        },
        {
            "operation": "trend",
            "period_column": "date",
            "metric_column": "revenue",
            "frequency": "year",
        },
    ],
)
def test_invalid_analysis(sales, configuration):

    with pytest.raises(AnalyticsExecutionError):

        execute(sales, **configuration)


def test_chart_observation_limit():

    dataframe = pd.DataFrame({
        "region": [
            f"Region {index}"
            for index in range(5001)
        ],
        "revenue": range(5001),
    })

    with pytest.raises(AnalyticsExecutionError):

        execute(
            dataframe,
            operation="group_by",
            group_column="region",
            metric_column="revenue",
        )


def test_rejects_empty_dataset(sales):

    with pytest.raises(AnalyticsExecutionError):

        execute(
            sales.iloc[:0],
            operation="statistics",
            metric_column="revenue",
        )


def test_rejects_unsupported_operation():

    with pytest.raises(ValidationError):

        AnalyticsRequest(
            operation="execute_python"
        )


def test_top_n_limit():

    with pytest.raises(ValidationError):

        AnalyticsRequest(
            operation="top_n",
            group_column="region",
            metric_column="revenue",
            top_n=101,
        )


def test_does_not_mutate_dataset(sales):

    original = sales.copy(deep=True)

    execute(
        sales,
        operation="group_by",
        group_column="region",
        metric_column="revenue",
    )

    pd.testing.assert_frame_equal(
        sales,
        original,
    )
