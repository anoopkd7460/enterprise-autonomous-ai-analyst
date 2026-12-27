
"""Secure PostgreSQL execution for authorized SQL analysis."""

import re
from contextlib import nullcontext
from app.database.sources import connect, current, describe
from collections.abc import Collection

import pandas as pd
from sqlalchemy import inspect, text

from app.database.db import engine
from app.security.sql_policy import (
    SQLPolicyError,
    validate_sql_query,
)


TABLE_NAME_PATTERN = re.compile(
    r"^public\.[a-z_][a-z0-9_]*$"
)



MAX_RESULT_ROWS = 10000
STATEMENT_TIMEOUT_MS = 10000
LOCK_TIMEOUT_MS = 3000


def normalize_allowed_tables(
    allowed_tables: Collection[str],
) -> frozenset[str]:
    """Validate trusted, schema-qualified table identifiers."""

    if allowed_tables is None:
        raise SQLPolicyError(
            "SQL authorization context is required"
        )

    source = current.get()
    if source:
        if frozenset(allowed_tables) != source.allowed:
            raise SQLPolicyError("Invalid source scope")
        return source.allowed

    normalized = set()

    for value in allowed_tables:
        if not isinstance(value, str):
            raise SQLPolicyError(
                "Invalid authorized table identifier"
            )

        name = value.strip().lower()

        if not TABLE_NAME_PATTERN.fullmatch(name):
            raise SQLPolicyError(
                "Unsupported authorized table identifier"
            )

        normalized.add(name)

    if not normalized:
        raise SQLPolicyError(
            "No authorized SQL tables"
        )

    return frozenset(normalized)


def get_authorized_schema(
    allowed_tables: Collection[str],
) -> str:
    """Return only the schemas authorized for this request."""

    allowed = normalize_allowed_tables(
        allowed_tables
    )

    source = current.get()
    if source:
        if allowed != source.allowed:
            raise SQLPolicyError("Invalid source scope")
        return describe(source)

    inspector = inspect(engine)
    descriptions = []

    for identifier in sorted(allowed):
        schema, table_name = identifier.split(
            ".",
            maxsplit=1,
        )

        if not inspector.has_table(
            table_name,
            schema=schema,
        ):
            raise SQLPolicyError(
                "An authorized table is unavailable"
            )

        columns = inspector.get_columns(
            table_name,
            schema=schema,
        )

        column_description = ", ".join(
            f"{column['name']} ({column['type']})"
            for column in columns
        )

        descriptions.append(
            f"Table `{identifier}`: "
            f"{column_description}"
        )

    return "\n".join(descriptions)


def execute_authorized_sql(
    query: str,
    allowed_tables: Collection[str],
) -> pd.DataFrame:
    """Execute authorized SQL with bounded resource consumption."""

    allowed = normalize_allowed_tables(
        allowed_tables
    )

    source = current.get()
    if source and source.engine == "mysql":
        validate_sql_query(query, allowed, dialect="mysql", namespace=source.database)
        with connect(source) as connection:
            tables = inspect(connection).get_table_names(schema=source.database)
            if not set(source.tables) <= set(tables):
                raise SQLPolicyError("Invalid physical table")
            with connection.execution_options(stream_results=True).exec_driver_sql(query) as cursor:
                rows = cursor.fetchmany(MAX_RESULT_ROWS + 1)
                if len(rows) > MAX_RESULT_ROWS:
                    raise SQLPolicyError("SQL result exceeds the permitted row limit")
                return pd.DataFrame.from_records(rows, columns=list(cursor.keys()))

    referenced = validate_sql_query(query, allowed)
    with (connect(source) if source else engine.connect()) as connection:
        with (nullcontext() if source else connection.begin()):

            if not source:
                connection.execute(
                    text("SET TRANSACTION READ ONLY")
                )

            connection.execute(
                text(
                    "SET LOCAL search_path TO "
                    "pg_catalog, public, pg_temp"
                )
            )

            connection.execute(
                text(
                    f"SET LOCAL statement_timeout = "
                    f"'{STATEMENT_TIMEOUT_MS}ms'"
                )
            )

            connection.execute(
                text(
                    f"SET LOCAL lock_timeout = "
                    f"'{LOCK_TIMEOUT_MS}ms'"
                )
            )

            for identifier in sorted(referenced):
                table_name = identifier.split(".", 1)[1]

                valid_table = connection.execute(
                    text(
                        """
                        SELECT EXISTS (
                            SELECT 1
                            FROM pg_catalog.pg_class AS c
                            WHERE c.oid = to_regclass(:qualified)
                            AND c.oid = to_regclass(:unqualified)
                            AND c.relkind = 'r'
                            AND NOT EXISTS (
                                SELECT 1
                                FROM pg_catalog.pg_inherits AS i
                                WHERE i.inhparent = c.oid
                            )
                        )
                        """
                    ),
                    {
                        "qualified": identifier,
                        "unqualified": table_name,
                    },
                ).scalar_one()

                if not valid_table:
                    raise SQLPolicyError(
                        "Invalid physical table resolution"
                    )

            streaming_connection = (
                connection.execution_options(
                    stream_results=True
                )
            )

            with streaming_connection.exec_driver_sql(
                query
            ) as cursor:

                columns = list(cursor.keys())

                rows = cursor.fetchmany(
                    MAX_RESULT_ROWS + 1
                )

                if len(rows) > MAX_RESULT_ROWS:
                    raise SQLPolicyError(
                        "SQL result exceeds the permitted row limit"
                    )

                result = pd.DataFrame.from_records(
                    rows,
                    columns=columns,
                )

    return result
