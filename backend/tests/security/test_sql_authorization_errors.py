"""Tests for SQL authorization enforcement at the API boundary."""

import pytest

from app.agents import sql_agent
from app.database import db
from app.api import routes
from app.api.main import app
from app.auth.sql_dependencies import get_allowed_sql_tables
from app.security.sql_policy import SQLPolicyError
from app.workflows import graph


def test_sql_policy_error_returns_forbidden(
    authenticated_client,
    monkeypatch,
):
    def denied_analysis(*args, **kwargs):
        raise SQLPolicyError(
            "SQL resource access denied"
        )

    monkeypatch.setattr(
        routes,
        "analyze_with_details",
        denied_analysis,
    )

    response = authenticated_client.post(
        "/api/v1/analyze",
        data={
            "question": "Show total revenue"
        },
    )

    assert response.status_code == 403

    assert response.json() == {
        "detail": (
            "The requested SQL analysis is not permitted."
        )
    }


def test_sql_error_does_not_expose_internal_details(
    authenticated_client,
    monkeypatch,
):
    private_message = (
        "Internal resource private.confidential_records"
    )

    def denied_analysis(*args, **kwargs):
        raise SQLPolicyError(private_message)

    monkeypatch.setattr(
        routes,
        "analyze_with_details",
        denied_analysis,
    )

    response = authenticated_client.post(
        "/api/v1/analyze",
        data={
            "question": "Show private records"
        },
    )

    assert response.status_code == 403
    assert private_message not in response.text
    assert "confidential_records" not in response.text


@pytest.mark.parametrize(
    "advanced_enabled",
    ["false", "true"],
)
def test_empty_permissions_denied_by_real_workflow(
    authenticated_client,
    monkeypatch,
    advanced_enabled,
):
    monkeypatch.setenv(
        "ADVANCED_WORKFLOW_ENABLED",
        advanced_enabled,
    )

    monkeypatch.setitem(
        app.dependency_overrides,
        get_allowed_sql_tables,
        lambda: frozenset(),
    )

    monkeypatch.setattr(
        graph,
        "chat",
        lambda *args, **kwargs: "sql",
    )

    def unexpected_llm_call(*args, **kwargs):
        pytest.fail(
            "SQL generation must not run without permissions"
        )

    monkeypatch.setattr(
        sql_agent,
        "chat",
        unexpected_llm_call,
    )

    response = authenticated_client.post(
        "/api/v1/analyze",
        data={
            "question": "Show total sales revenue"
        },
    )

    assert response.status_code == 403


def test_empty_permissions_never_use_legacy_sql(
    authenticated_client,
    monkeypatch,
):
    monkeypatch.setenv(
        "ADVANCED_WORKFLOW_ENABLED",
        "false",
    )

    monkeypatch.setitem(
        app.dependency_overrides,
        get_allowed_sql_tables,
        lambda: frozenset(),
    )

    monkeypatch.setattr(
        graph,
        "chat",
        lambda *args, **kwargs: "sql",
    )

    def forbidden_legacy_execution(*args, **kwargs):
        pytest.fail(
            "Unrestricted SQL execution was invoked"
        )

    monkeypatch.setattr(
        db,
        "run_sql",
        forbidden_legacy_execution,
    )

    response = authenticated_client.post(
        "/api/v1/analyze",
        data={
            "question": "Show total sales revenue"
        },
    )

    assert response.status_code == 403
