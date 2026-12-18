
"""Tests for SQL table authorization."""

import pytest

from app.security.sql_policy import (
    SQLPolicyError,
    validate_sql_query,
)


ALLOWED = {"public.sales"}


def test_authorized_table():
    result = validate_sql_query(
        "SELECT * FROM sales",
        ALLOWED,
    )
    assert result == {"public.sales"}


def test_schema_qualified_table():
    result = validate_sql_query(
        "SELECT SUM(revenue) FROM public.sales",
        ALLOWED,
    )
    assert result == {"public.sales"}


def test_unauthorized_table():
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            "SELECT * FROM hr_records",
            ALLOWED,
        )


def test_unauthorized_join():
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            """
            SELECT *
            FROM sales s
            JOIN hr_records h ON s.region = h.region
            """,
            ALLOWED,
        )


def test_unauthorized_subquery():
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            """
            SELECT *
            FROM sales
            WHERE region IN (
                SELECT region FROM hr_records
            )
            """,
            ALLOWED,
        )


def test_authorized_cte():
    result = validate_sql_query(
        """
        WITH regional_sales AS (
            SELECT region, SUM(revenue) AS total
            FROM sales
            GROUP BY region
        )
        SELECT * FROM regional_sales
        """,
        ALLOWED,
    )

    assert result == {"public.sales"}


def test_unauthorized_cte():
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            """
            WITH private_data AS (
                SELECT * FROM hr_records
            )
            SELECT * FROM private_data
            """,
            ALLOWED,
        )


def test_multiple_statements_denied():
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            "SELECT * FROM sales; SELECT * FROM hr_records",
            ALLOWED,
        )


def test_delete_denied():
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            "DELETE FROM sales",
            ALLOWED,
        )


def test_update_denied():
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            "UPDATE sales SET revenue = 0",
            ALLOWED,
        )


def test_no_permissions_denied():
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            "SELECT * FROM sales",
            set(),
        )


def test_invalid_sql_denied():
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            "SELECT FROM",
            ALLOWED,
        )


def test_select_without_business_table_denied():
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            "SELECT current_user",
            ALLOWED,
        )
