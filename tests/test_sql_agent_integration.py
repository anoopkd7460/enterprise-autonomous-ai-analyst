"""Integration tests for authorized SQL agent execution."""

from unittest.mock import MagicMock

import pandas as pd
import pytest

from app.agents import sql_agent
from app.security.sql_policy import SQLPolicyError
from app.workflows import graph


ALLOWED_TABLES = frozenset({"public.sales"})

QUESTION = "How many sales records are available?"

VALID_QUERY = (
    "SELECT COUNT(*) AS total_records FROM public.sales"
)


@pytest.fixture
def authorized_llm(monkeypatch):
    llm = MagicMock(
        side_effect=[
            VALID_QUERY,
            "The database contains 1500 sales records.",
        ]
    )

    monkeypatch.setattr(
        sql_agent,
        "chat",
        llm,
    )

    return llm


def test_authorized_sql_agent_returns_actual_data(
    authorized_llm,
):
    result = sql_agent.answer_question(
        QUESTION,
        allowed_tables=ALLOWED_TABLES,
    )

    assert isinstance(
        result,
        sql_agent.SQLAgentResult,
    )

    assert result.question == QUESTION
    assert result.sql_query == VALID_QUERY

    assert isinstance(
        result.data,
        pd.DataFrame,
    )

    assert int(
        result.data.iloc[0]["total_records"]
    ) == 1500

    assert "1500" in result.explanation

    assert authorized_llm.call_count == 2


def test_actual_database_evidence_reaches_llm(
    authorized_llm,
):
    sql_agent.answer_question(
        QUESTION,
        allowed_tables=ALLOWED_TABLES,
    )

    generation_call = authorized_llm.call_args_list[0]
    explanation_call = authorized_llm.call_args_list[1]

    generation_prompt = generation_call.args[1]
    explanation_prompt = explanation_call.args[1]

    assert "public.sales" in generation_prompt

    assert "1500" in explanation_prompt
    assert "total_records" in explanation_prompt
    assert VALID_QUERY in explanation_prompt


def test_initial_generation_loads_schema_once(
    monkeypatch,
    authorized_llm,
):
    original = sql_agent.get_authorized_schema

    schema_lookup = MagicMock(
        wraps=original,
    )

    monkeypatch.setattr(
        sql_agent,
        "get_authorized_schema",
        schema_lookup,
    )

    sql_agent.answer_question(
        QUESTION,
        allowed_tables=ALLOWED_TABLES,
    )

    schema_lookup.assert_called_once_with(
        ALLOWED_TABLES
    )


def test_sql_execution_error_can_be_corrected(
    monkeypatch,
):
    invalid_query = (
        "SELECT nonexistent_column FROM public.sales"
    )

    llm = MagicMock(
        side_effect=[
            invalid_query,
            VALID_QUERY,
            "The database contains 1500 sales records.",
        ]
    )

    monkeypatch.setattr(
        sql_agent,
        "chat",
        llm,
    )

    result = sql_agent.answer_question(
        QUESTION,
        allowed_tables=ALLOWED_TABLES,
    )

    assert result.sql_query == VALID_QUERY

    assert int(
        result.data.iloc[0]["total_records"]
    ) == 1500

    assert llm.call_count == 3

    retry_prompt = llm.call_args_list[1].args[1]

    assert invalid_query in retry_prompt
    assert "Execution error type:" in retry_prompt


def test_policy_rejection_never_triggers_retry(
    monkeypatch,
):
    llm = MagicMock(
        return_value=(
            "SELECT * FROM pg_catalog.pg_user"
        )
    )

    monkeypatch.setattr(
        sql_agent,
        "chat",
        llm,
    )

    with pytest.raises(SQLPolicyError):
        sql_agent.answer_question(
            QUESTION,
            allowed_tables=ALLOWED_TABLES,
        )

    llm.assert_called_once()


def test_sql_retries_are_bounded(
    monkeypatch,
):
    llm = MagicMock(
        return_value=(
            "SELECT nonexistent_column FROM public.sales"
        )
    )

    monkeypatch.setattr(
        sql_agent,
        "chat",
        llm,
    )

    from sqlalchemy.exc import DBAPIError

    with pytest.raises(DBAPIError):
        sql_agent.answer_question(
            QUESTION,
            allowed_tables=ALLOWED_TABLES,
        )

    assert llm.call_count == (
        sql_agent.MAX_SQL_RETRIES + 1
    )


@pytest.mark.parametrize(
    "advanced",
    ["false", "true"],
)
def test_workflow_returns_authorized_sql_evidence(
    monkeypatch,
    authorized_llm,
    advanced,
):
    monkeypatch.setenv(
        "ADVANCED_WORKFLOW_ENABLED",
        advanced,
    )

    monkeypatch.setattr(
        graph,
        "chat",
        lambda *args, **kwargs: "sql",
    )

    if advanced == "true":
        from app.workflows import advanced_graph

        monkeypatch.setattr(
            advanced_graph,
            "synthesize_advanced_answer",
            lambda state: state["sql_result"]["explanation"],
        )

    result = graph.analyze_with_details(
        QUESTION,
        allowed_tables=ALLOWED_TABLES,
        allowed_document_ids=frozenset(),
    )

    assert result["sql_result"] is not None

    assert result["sql_result"]["sql_query"] == VALID_QUERY

    assert "1500" in result["final_answer"]

    assert authorized_llm.call_count == 2
