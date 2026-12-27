
"""Shared test fixtures for API authentication."""

import pytest

from fastapi.testclient import TestClient

from app.api.main import app
from app.auth.dependencies import get_current_user
from app.auth.models import User
from app.auth.sql_dependencies import get_allowed_sql_tables
from app.auth.resource_dependencies import get_allowed_document_ids


@pytest.fixture
def authenticated_client(monkeypatch):
    """Create an API client authenticated as an Analyst."""

    analyst = User(
        id="00000000-0000-4000-8000-000000000001",
        email="analyst@example.invalid",
        password_hash="test-only-hash",
        role="analyst",
        is_active=True,
    )

    def override_current_user():
        return analyst

    previous = app.dependency_overrides.get(
        get_current_user
    )

    app.dependency_overrides[get_current_user] = (
        override_current_user
    )

    app.dependency_overrides[get_allowed_sql_tables] = (
        lambda: frozenset({'public.sales'})
    )

    monkeypatch.setitem(
        app.dependency_overrides,
        get_allowed_document_ids,
        lambda: frozenset(),
    )

    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.pop(
            get_allowed_sql_tables,
            None,
        )
        if previous is None:
            app.dependency_overrides.pop(
                get_current_user,
                None,
            )
        else:
            app.dependency_overrides[get_current_user] = (
                previous
            )
