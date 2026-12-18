"""Integration tests for secure PostgreSQL query execution."""

import pandas as pd
import pytest

from app.security import sql_execution
from app.security.sql_policy import SQLPolicyError


ALLOWED = frozenset({"public.sales"})


def test_authorized_query_executes():
    result = sql_execution.execute_authorized_sql(
        "SELECT COUNT(*) AS total_rows FROM public.sales",
        ALLOWED,
    )

    assert isinstance(result, pd.DataFrame)
    assert len(result) == 1
    assert result.iloc[0]["total_rows"] > 0


def test_authorized_aggregate_executes():
    result = sql_execution.execute_authorized_sql(
        """
        SELECT SUM(revenue) AS total_revenue
        FROM public.sales
        """,
        ALLOWED,
    )

    assert len(result) == 1
    assert result.iloc[0]["total_revenue"] > 0


def test_result_within_row_limit(monkeypatch):
    monkeypatch.setattr(
        sql_execution,
        "MAX_RESULT_ROWS",
        5,
    )

    result = sql_execution.execute_authorized_sql(
        "SELECT * FROM public.sales LIMIT 5",
        ALLOWED,
    )

    assert len(result) == 5


def test_result_above_row_limit_is_denied(monkeypatch):
    monkeypatch.setattr(
        sql_execution,
        "MAX_RESULT_ROWS",
        5,
    )

    with pytest.raises(
        SQLPolicyError,
        match="row limit",
    ):
        sql_execution.execute_authorized_sql(
            "SELECT * FROM public.sales LIMIT 6",
            ALLOWED,
        )
