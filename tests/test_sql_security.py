"""Regression tests for SQL authorization boundaries."""

import pytest

from app.security.sql_policy import (
    SQLPolicyError,
    validate_sql_query,
)


ALLOWED = frozenset({"public.sales"})


@pytest.mark.parametrize(
    "query",
    [
        "SELECT * FROM public.sales",
        "SELECT * FROM SALES",
        'SELECT * FROM "public"."sales"',
        "SELECT SUM(revenue) FROM sales",
        "SELECT COUNT(*) FROM sales",
        "SELECT AVG(revenue) FROM sales",
        "SELECT region, SUM(revenue) FROM sales GROUP BY region",
        "SELECT ROUND(AVG(revenue), 2) FROM sales",
        """
        WITH regional AS (
            SELECT region, SUM(revenue) AS total
            FROM sales
            GROUP BY region
        )
        SELECT * FROM regional
        """,
        """
        SELECT *
        FROM (
            SELECT region, revenue
            FROM sales
        ) AS filtered_sales
        """,
    ],
)
def test_valid_analytical_queries(query):
    assert validate_sql_query(
        query,
        ALLOWED,
    ) == {"public.sales"}


@pytest.mark.parametrize(
    "query",
    [
        'SELECT * FROM public."SALES"',
        'SELECT * FROM "PUBLIC".sales',
        "SELECT * FROM private.sales",
        "SELECT * FROM pg_catalog.pg_user",
        "SELECT * FROM information_schema.tables",
        "SELECT * FROM sales FOR UPDATE",
        "SELECT * INTO copied_sales FROM sales",
        """
        WITH changed AS (
            DELETE FROM sales RETURNING *
        )
        SELECT * FROM changed
        """,
        """
        WITH RECURSIVE records AS (
            SELECT * FROM sales
            UNION ALL
            SELECT * FROM records
        )
        SELECT * FROM records
        """,
        "SELECT pg_sleep(30) FROM sales",
        "SELECT set_config('search_path', 'public', false) FROM sales",
        "SELECT pg_read_file('/etc/passwd') FROM sales",
        "SELECT current_setting('search_path') FROM sales",
        "SELECT unknown_function(revenue) FROM sales",
        "SELECT pg_catalog.sum(revenue) FROM sales",
        """
        SELECT * FROM sales
        UNION ALL
        SELECT * FROM private_records
        """,
        """
        SELECT *
        FROM private_records
        WHERE EXISTS (
            WITH private_records AS (
                SELECT * FROM sales
            )
            SELECT * FROM private_records
        )
        """,
        """
        SELECT *
        FROM sales
        CROSS JOIN generate_series(1, 10)
        """,
    ],
)
def test_unsafe_queries_are_rejected(query):
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            query,
            ALLOWED,
        )


def test_oversized_query_rejected():
    query = (
        "SELECT * FROM sales "
        + " " * 20001
    )

    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            query,
            ALLOWED,
        )
