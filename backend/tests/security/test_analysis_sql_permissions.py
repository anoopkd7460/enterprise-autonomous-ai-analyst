"""Tests for SQL authorization context in API requests."""

from fastapi.testclient import TestClient

from app.api import routes
from app.api.main import app
from app.auth.dependencies import get_current_user
from app.auth.models import User
from app.auth.sql_dependencies import get_allowed_sql_tables


def make_analyst():
    return User(
        id="00000000-0000-4000-8000-000000000003",
        email="sql-analyst@example.invalid",
        password_hash="test-only-hash",
        role="analyst",
        is_active=True,
    )


def test_api_forwards_authorized_tables(monkeypatch):
    received = {}

    def fake_analysis(
        question,
        dataframe=None,
        allowed_tables=None,
        allowed_document_ids=None,
    ):
        received["allowed_tables"] = allowed_tables

        return {
            "final_answer": "Authorized analysis completed.",
            "analytics_result": None,
        }

    monkeypatch.setattr(
        routes,
        "analyze_with_details",
        fake_analysis,
    )

    app.dependency_overrides[get_current_user] = make_analyst
    app.dependency_overrides[get_allowed_sql_tables] = (
        lambda: frozenset({"public.sales"})
    )

    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/v1/analyze",
                data={"question": "Show total sales revenue"},
            )

        assert response.status_code == 200
        assert received["allowed_tables"] == frozenset(
            {"public.sales"}
        )

    finally:
        app.dependency_overrides.pop(
            get_current_user,
            None,
        )
        app.dependency_overrides.pop(
            get_allowed_sql_tables,
            None,
        )


def test_api_preserves_empty_sql_permissions(monkeypatch):
    received = {}

    def fake_analysis(
        question,
        dataframe=None,
        allowed_tables=None,
        allowed_document_ids=None,
    ):
        received["allowed_tables"] = allowed_tables

        return {
            "final_answer": "Workflow invoked.",
            "analytics_result": None,
        }

    monkeypatch.setattr(
        routes,
        "analyze_with_details",
        fake_analysis,
    )

    app.dependency_overrides[get_current_user] = make_analyst
    app.dependency_overrides[get_allowed_sql_tables] = (
        lambda: frozenset()
    )

    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/v1/analyze",
                data={"question": "Show total sales revenue"},
            )

        assert response.status_code == 200
        assert received["allowed_tables"] == frozenset()

    finally:
        app.dependency_overrides.pop(
            get_current_user,
            None,
        )
        app.dependency_overrides.pop(
            get_allowed_sql_tables,
            None,
        )
