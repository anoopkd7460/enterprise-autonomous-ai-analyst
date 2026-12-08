"""Tests for mandatory SQL authorization."""

import pytest

from app.agents import sql_agent
from app.database import db
from app.security import sql_execution
from app.security.sql_policy import SQLPolicyError
from app.workflows import graph


@pytest.mark.parametrize(
    "permissions",
    [None, frozenset()],
)
def test_sql_agent_denies_missing_permissions(
    monkeypatch,
    permissions,
):
    def forbidden_call(*args, **kwargs):
        pytest.fail(
            "SQL generation must not run without permissions"
        )

    monkeypatch.setattr(
        sql_agent,
        "chat",
        forbidden_call,
    )

    with pytest.raises(SQLPolicyError):
        sql_agent.answer_question(
            "Show total revenue",
            allowed_tables=permissions,
        )


def test_sql_generation_requires_permissions(
    monkeypatch,
):
    def forbidden_call(*args, **kwargs):
        pytest.fail(
            "LLM must not receive unrestricted schema"
        )

    monkeypatch.setattr(
        sql_agent,
        "chat",
        forbidden_call,
    )

    with pytest.raises(SQLPolicyError):
        sql_agent.generate_sql(
            "Show all records"
        )


def test_sql_retry_requires_permissions():
    with pytest.raises(SQLPolicyError):
        sql_agent.generate_sql_with_retry(
            "Show total revenue"
        )


def test_legacy_database_executor_denies_access(
    monkeypatch,
):
    def forbidden_connection(*args, **kwargs):
        pytest.fail(
            "Database connection must not be opened"
        )

    monkeypatch.setattr(
        sql_execution.engine,
        "connect",
        forbidden_connection,
    )

    with pytest.raises(SQLPolicyError):
        db.run_sql(
            "SELECT * FROM public.sales"
        )


def test_legacy_schema_access_is_denied():
    with pytest.raises(SQLPolicyError):
        db.get_schema_description()


def test_planner_rejects_missing_authorization(
    monkeypatch,
):
    def forbidden_workflow(*args, **kwargs):
        pytest.fail(
            "Workflow must not run without authorization"
        )

    monkeypatch.setattr(
        graph,
        "analyze_with_details",
        forbidden_workflow,
    )

    with pytest.raises(SQLPolicyError):
        graph.answer_question(
            "Show confidential records"
        )


def test_planner_preserves_empty_authorization(
    monkeypatch,
):
    received = {}

    def fake_analysis(
        question,
        dataframe=None,
        allowed_tables=None,
        allowed_document_ids=None,
    ):
        received["allowed_tables"] = allowed_tables

        return {
            "final_answer": "Analysis completed"
        }

    monkeypatch.setattr(
        graph,
        "analyze_with_details",
        fake_analysis,
    )

    graph.answer_question(
        "Analyze uploaded dataset",
        allowed_tables=frozenset(),
    )

    assert received["allowed_tables"] == frozenset()
