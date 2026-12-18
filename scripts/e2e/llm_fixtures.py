"""Deterministic response fixtures for isolated E2E workflows."""

import re

from llm_guard import (
    DeterministicLLM,
    ResponseRule,
    UnexpectedLLMRequest,
)


SQL_QUESTION = "What are the total units sold?"

SQL_QUERY = (
    "SELECT SUM(units_sold) AS total_units "
    "FROM public.sales"
)

SQL_ANSWER = (
    "Total units sold: 100. "
    "Recommendation: Review regional sales performance."
)


def require(condition: bool, message: str) -> None:
    """Reject missing or incorrect fixture evidence."""

    if not condition:
        raise UnexpectedLLMRequest(message)


def is_sql_generation(system: str, user: str) -> bool:
    return (
        "Convert business questions into valid PostgreSQL SELECT queries."
        in system
        and f"Question: {SQL_QUESTION}\n" in user
        and user.rstrip().endswith("SQL query:")
    )


def generate_sql(system: str, user: str) -> str:
    del system

    require(
        user.startswith("Schema:\n"),
        "Authorized schema missing.",
    )

    schema = user.split("\n\nQuestion:", 1)[0]

    require(
        bool(re.search(r"\bsales\b", schema, re.IGNORECASE)),
        "Sales table missing from authorized schema.",
    )

    require(
        bool(re.search(r"\bunits_sold\b", schema, re.IGNORECASE)),
        "Required units column missing.",
    )

    return SQL_QUERY


def is_sql_explanation(system: str, user: str) -> bool:
    return (
        "You are a business analyst presenting findings to an executive."
        in system
        and user.startswith(f"Question: {SQL_QUESTION}\n")
    )


def explain_sql(system: str, user: str) -> str:
    del system

    require(
        f"SQL used: {SQL_QUERY}\n" in user,
        "Unexpected SQL query.",
    )

    match = re.search(
        r"Result data \(first 20 rows\):\n"
        r"(.*?)\n\nTotal rows returned: (\d+)\s*$",
        user,
        flags=re.DOTALL,
    )

    require(
        match is not None,
        "SQL result evidence missing.",
    )

    preview, row_count = match.groups()

    require(
        row_count == "1",
        "Unexpected SQL result row count.",
    )

    lines = [
        line.strip()
        for line in preview.splitlines()
        if line.strip()
    ]

    require(
        len(lines) == 2,
        "Unexpected SQL result shape.",
    )

    require(
        lines[0] == "total_units",
        "Unexpected SQL result column.",
    )

    require(
        bool(re.fullmatch(r"100(?:\.0+)?", lines[1])),
        "SQL result does not match the seeded fixture.",
    )

    return SQL_ANSWER


def build_provider() -> DeterministicLLM:
    provider = DeterministicLLM()

    provider.register(
        ResponseRule(
            name="document-routing",
            predicate=lambda system, user: (
                "You decide which data source is needed" in system
                and user.strip() == "What is the policy code in the document?"
            ),
            responder=lambda system, user: "document",
        )
    )

    provider.register(
        ResponseRule(
            name="document-answer",
            predicate=lambda system, user: (
                user.startswith("Document excerpts:\n")
                and "Question: What is the policy code in the document?" in user
            ),
            responder=lambda system, user: (
                "The policy code is E2EPOLICY742."
                if "E2EPOLICY742" in user
                else "Insufficient document evidence."
            ),
        )
    )

    provider.register(
        ResponseRule(
            name="sql-routing",
            predicate=lambda system, user: (
                "You decide which data source is needed"
                in system
                and user.strip() == SQL_QUESTION
            ),
            responder=lambda system, user: "sql",
        )
    )

    provider.register(
        ResponseRule(
            name="sql-generation",
            predicate=is_sql_generation,
            responder=generate_sql,
        )
    )

    provider.register(
        ResponseRule(
            name="sql-explanation",
            predicate=is_sql_explanation,
            responder=explain_sql,
        )
    )

    return provider


def expect_rejection(action, description: str) -> None:
    try:
        action()
    except UnexpectedLLMRequest:
        print(f"PASS: {description}")
    else:
        raise AssertionError(
            f"Expected rejection: {description}"
        )


def self_test() -> None:
    provider = build_provider()

    generation_system = (
        "Convert business questions into valid "
        "PostgreSQL SELECT queries."
    )

    explanation_system = (
        "You are a business analyst presenting "
        "findings to an executive."
    )

    generation_prompt = (
        "Schema:\n"
        "public.sales (units_sold INTEGER)\n\n"
        f"Question: {SQL_QUESTION}\n\n"
        "SQL query:"
    )

    explanation_prompt = (
        f"Question: {SQL_QUESTION}\n\n"
        f"SQL used: {SQL_QUERY}\n\n"
        "Result data (first 20 rows):\n"
        " total_units\n"
        "         100\n\n"
        "Total rows returned: 1"
    )

    assert provider.chat(
        generation_system,
        generation_prompt,
    ) == SQL_QUERY

    print("PASS: SQL generation fixture")

    assert provider.chat(
        explanation_system,
        explanation_prompt,
    ) == SQL_ANSWER

    print("PASS: Evidence-based SQL explanation")

    assert provider.chat(
        explanation_system,
        explanation_prompt,
    ) == SQL_ANSWER

    print("PASS: Repeatable SQL explanation")

    expect_rejection(
        lambda: provider.chat(
            generation_system,
            generation_prompt.replace(
                "public.sales",
                "public.other_table",
            ),
        ),
        "Unauthorized schema rejected",
    )

    expect_rejection(
        lambda: provider.chat(
            generation_system,
            generation_prompt.replace(
                "units_sold",
                "unknown_column",
            ),
        ),
        "Missing required column rejected",
    )

    expect_rejection(
        lambda: provider.chat(
            explanation_system,
            explanation_prompt.replace(
                "         100",
                "         999",
            ),
        ),
        "Incorrect numerical evidence rejected",
    )

    expect_rejection(
        lambda: provider.chat(
            explanation_system,
            explanation_prompt.replace(
                "Total rows returned: 1",
                "Total rows returned: 2",
            ),
        ),
        "Incorrect result row count rejected",
    )

    expect_rejection(
        lambda: provider.chat(
            explanation_system,
            explanation_prompt.replace(
                " total_units",
                " wrong_column",
            ),
        ),
        "Incorrect result column rejected",
    )

    expect_rejection(
        lambda: provider.chat(
            generation_system,
            generation_prompt.replace(
                SQL_QUESTION,
                "Unknown business question",
            ),
        ),
        "Unconfigured question rejected",
    )

    expect_rejection(
        lambda: provider.chat(
            explanation_system,
            explanation_prompt.replace(
                SQL_QUERY,
                "SELECT 100",
            ),
        ),
        "Unexpected SQL query rejected",
    )

    print("LLM FIXTURES: 10/10 CHECKS PASSED")


if __name__ == "__main__":
    self_test()