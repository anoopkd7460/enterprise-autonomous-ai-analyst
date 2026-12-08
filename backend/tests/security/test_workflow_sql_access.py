
"""Tests for authorization propagation through SQL workflows."""

from types import SimpleNamespace

import pandas as pd
import pytest

from app.security.sql_policy import SQLPolicyError
from app.workflows import agent_adapters, graph
from app.workflows.advanced_graph import build_advanced_graph


def make_sql_result():
    return SimpleNamespace(
        sql_query="SELECT SUM(revenue) FROM public.sales",
        explanation="Revenue analysis completed.",
        data=pd.DataFrame(
            [{"total_revenue": 1000}]
        ),
    )


def test_standard_workflow_forwards_permissions(monkeypatch):
    received = {}

    def fake_sql_answer(question, allowed_tables=None):
        received["question"] = question
        received["allowed_tables"] = allowed_tables
        return make_sql_result()

    monkeypatch.setattr(
        graph,
        "sql_answer",
        fake_sql_answer,
    )

    state = {
        "question": "What is the total revenue?",
        "allowed_tables": frozenset({"public.sales"}),
        "sql_result": None,
    }

    result = graph.call_sql_agent(state)

    assert received["allowed_tables"] == frozenset({
        "public.sales"
    })
    assert result["sql_result"]["explanation"]


def test_standard_workflow_preserves_empty_permissions(
    monkeypatch,
):
    received = {}

    def fake_sql_answer(question, allowed_tables=None):
        received["allowed_tables"] = allowed_tables
        return make_sql_result()

    monkeypatch.setattr(
        graph,
        "sql_answer",
        fake_sql_answer,
    )

    graph.call_sql_agent({
        "question": "Show sales",
        "allowed_tables": frozenset(),
    })

    assert received["allowed_tables"] == frozenset()


def test_advanced_adapter_forwards_permissions(monkeypatch):
    received = {}

    def fake_sql_answer(question, allowed_tables=None):
        received["allowed_tables"] = allowed_tables
        return make_sql_result()

    monkeypatch.setattr(
        agent_adapters,
        "sql_answer",
        fake_sql_answer,
    )

    result = agent_adapters.sql_agent_adapter({
        "question": "Show sales",
        "allowed_tables": frozenset({"public.sales"}),
    })

    assert received["allowed_tables"] == frozenset({
        "public.sales"
    })
    assert result["row_count"] == 1


def test_advanced_adapter_preserves_empty_permissions(
    monkeypatch,
):
    received = {}

    def fake_sql_answer(question, allowed_tables=None):
        received["allowed_tables"] = allowed_tables
        return make_sql_result()

    monkeypatch.setattr(
        agent_adapters,
        "sql_answer",
        fake_sql_answer,
    )

    agent_adapters.sql_agent_adapter({
        "question": "Show sales",
        "allowed_tables": frozenset(),
    })

    assert received["allowed_tables"] == frozenset()


def test_advanced_supervisor_propagates_access_denial():
    def forbidden_sql_agent(state):
        raise SQLPolicyError(
            "SQL resource access denied"
        )

    workflow = build_advanced_graph({
        "sql": forbidden_sql_agent,
    })

    with pytest.raises(SQLPolicyError):
        workflow.invoke({
            "question": "Show private sales",
            "route": "sql",
            "dataframe": None,
            "allowed_tables": frozenset(),
        })
