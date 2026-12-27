
"""Tests for authorized SQL execution."""

from unittest.mock import patch

import pytest

from app.security.sql_execution import (
    execute_authorized_sql,
    get_authorized_schema,
    normalize_allowed_tables,
)
from app.security.sql_policy import SQLPolicyError


def test_normalize_authorized_tables():
    result = normalize_allowed_tables(
        {"public.sales"}
    )

    assert result == frozenset({
        "public.sales"
    })


def test_empty_permissions_denied():
    with pytest.raises(SQLPolicyError):
        normalize_allowed_tables(
            set()
        )


def test_unqualified_table_identifier_denied():
    with pytest.raises(SQLPolicyError):
        normalize_allowed_tables(
            {"sales"}
        )


def test_invalid_table_identifier_denied():
    with pytest.raises(SQLPolicyError):
        normalize_allowed_tables(
            {"public.sales; DROP TABLE users"}
        )


def test_unauthorized_query_never_connects():
    with patch(
        "app.security.sql_execution.engine"
    ) as mock_engine:

        with pytest.raises(SQLPolicyError):
            execute_authorized_sql(
                "SELECT * FROM hr_records",
                {"public.sales"},
            )

        mock_engine.connect.assert_not_called()


def test_query_without_permissions_never_connects():
    with patch(
        "app.security.sql_execution.engine"
    ) as mock_engine:

        with pytest.raises(SQLPolicyError):
            execute_authorized_sql(
                "SELECT * FROM sales",
                set(),
            )

        mock_engine.connect.assert_not_called()


def test_authorized_schema_rejects_empty_permissions():
    with pytest.raises(SQLPolicyError):
        get_authorized_schema(
            set()
        )
