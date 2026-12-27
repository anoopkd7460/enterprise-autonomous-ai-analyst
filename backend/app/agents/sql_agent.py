
"""SQL Agent for business analysis with mandatory resource authorization."""

from collections.abc import Collection
from dataclasses import dataclass

import pandas as pd

from app.llm.client import chat
from app.database.sources import current
from app.security.sql_execution import (
    execute_authorized_sql,
    get_authorized_schema,
)
from app.security.sql_policy import SQLPolicyError
from app.utils.logger import get_logger


logger = get_logger(__name__)


SQL_SYSTEM_PROMPT = """
You are a senior data analyst.

Convert business questions into valid PostgreSQL SELECT queries.

Rules:
- Return only SQL, without markdown or explanations.
- Use only the tables and columns in the provided schema.
- Generate a single read-only SELECT query.
- Do not use INSERT, UPDATE, DELETE, CREATE, DROP or ALTER.
- Do not use SELECT INTO or row-locking statements.
- Use PostgreSQL-compatible syntax.
- Use the reporting year supplied by the user.
- Do not invent unavailable schema information.
- For a question combining SQL and a report, answer only the database
  part. Do not infer filters from a separate request for an explanation.
  Preserve filters explicitly attached to the requested metric.
- For a single overall total return one row with one aggregate column.
  Do not add a breakdown unless requested.
"""


def _sql_prompt() -> str:
    source = current.get()
    if source and source.engine == "mysql":
        return SQL_SYSTEM_PROMPT.replace("PostgreSQL", "MySQL 8") + (
            "Use exact lower-case table names. Avoid comments and session variables."
        )
    return SQL_SYSTEM_PROMPT


EXPLAIN_SYSTEM_PROMPT = """
You are a business analyst presenting findings to an executive.

Given the question, SQL query and actual data, provide:
1. A direct answer in 2-3 sentences.
2. One concrete, actionable recommendation.

Avoid technical jargon.
Do not invent unsupported numerical findings.
"""


MAX_SQL_RETRIES = 2


@dataclass
class SQLAgentResult:
    question: str
    sql_query: str
    data: pd.DataFrame
    explanation: str


def _clean_sql(raw: str) -> str:
    """Remove Markdown formatting from generated SQL."""

    return (
        raw.replace("```sql", "")
        .replace("```", "")
        .strip()
    )


def _get_schema(
    allowed_tables: Collection[str] | None = None,
) -> str:
    """Retrieve schema using trusted resource permissions."""

    if not allowed_tables:
        raise SQLPolicyError(
            "Authorized SQL tables are required"
        )

    return get_authorized_schema(
        allowed_tables
    )


def generate_sql(
    question: str,
    allowed_tables: Collection[str] | None = None,
) -> str:
    """Generate SQL using only the available schema."""

    schema = _get_schema(
        allowed_tables
    )

    return _generate_sql_from_schema(
        question,
        schema,
    )


def _generate_sql_from_schema(
    question: str,
    schema: str,
) -> str:
    """Generate SQL from an already authorized schema."""

    prompt = (
        f"Schema:\n{schema}\n\n"
        f"Question: {question}\n\n"
        "SQL query:"
    )

    sql = _clean_sql(
        chat(
            _sql_prompt(),
            prompt,
        )
    )

    logger.info(
        "SQL Agent generated a query"
    )

    return sql


def generate_sql_with_retry(
    question: str,
    allowed_tables: Collection[str] | None = None,
) -> tuple[str, pd.DataFrame]:
    """Generate and execute SQL with mandatory authorization."""

    if not allowed_tables:
        raise SQLPolicyError(
            "Authorized SQL tables are required"
        )

    allowed_tables = frozenset(allowed_tables)

    schema = _get_schema(
        allowed_tables
    )

    sql = _generate_sql_from_schema(
        question,
        schema,
    )

    for attempt in range(MAX_SQL_RETRIES + 1):
        try:
            data = execute_authorized_sql(
                sql,
                allowed_tables,
            )

            return sql, data

        except SQLPolicyError:
            raise

        except Exception as exc:
            logger.warning(
                "SQL execution failed on attempt %d",
                attempt + 1,
            )

            if attempt == MAX_SQL_RETRIES:
                raise

            fix_prompt = (
                f"Schema:\n{schema}\n\n"
                f"Question: {question}\n\n"
                f"Failed SQL:\n{sql}\n\n"
                f"Execution error type: "
                f"{type(exc).__name__}\n\n"
                "Fix the SQL query. "
                "Return only the corrected query."
            )

            sql = _clean_sql(
                chat(
                    _sql_prompt(),
                    fix_prompt,
                )
            )

    raise RuntimeError(
        "SQL execution failed"
    )


def explain_result(
    question: str,
    sql_query: str,
    data: pd.DataFrame,
) -> str:
    """Explain SQL results using the actual returned data."""

    preview = data.head(20).to_string(
        index=False
    )

    prompt = (
        f"Question: {question}\n\n"
        f"SQL used: {sql_query}\n\n"
        f"Result data (first 20 rows):\n"
        f"{preview}\n\n"
        f"Total rows returned: {len(data)}"
    )

    return chat(
        EXPLAIN_SYSTEM_PROMPT,
        prompt,
    )


def answer_question(
    question: str,
    allowed_tables: Collection[str] | None = None,
) -> SQLAgentResult:
    """Run SQL analysis using mandatory resource permissions."""

    if not allowed_tables:
        raise SQLPolicyError(
            "Authorized SQL tables are required"
        )

    sql_query, data = generate_sql_with_retry(
        question,
        allowed_tables=allowed_tables,
    )

    explanation = explain_result(
        question,
        sql_query,
        data,
    )

    return SQLAgentResult(
        question=question,
        sql_query=sql_query,
        data=data,
        explanation=explanation,
    )

