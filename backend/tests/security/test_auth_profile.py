"""Verify authenticated user profile responses."""

import pytest
from fastapi.testclient import TestClient

from app.api.main import app
from app.auth.dependencies import get_current_user
from app.auth.models import User


@pytest.mark.parametrize(
    "role",
    ["admin", "analyst", "viewer"],
)
def test_profile_returns_authenticated_role(role):

    user = User(
        id="00000000-0000-4000-8000-000000000001",
        email="profile@example.invalid",
        password_hash="unused-test-hash",
        is_active=True,
        role=role,
    )

    previous = app.dependency_overrides.copy()

    try:
        app.dependency_overrides[get_current_user] = (
            lambda: user
        )

        with TestClient(app) as client:
            response = client.get("/api/v1/auth/me")

        assert response.status_code == 200

        assert response.json() == {
            "id": user.id,
            "email": user.email,
            "is_active": True,
            "role": role,
        }

        assert "password_hash" not in response.json()

    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(previous)


def test_profile_requires_authentication():

    with TestClient(app) as client:
        response = client.get("/api/v1/auth/me")

    assert response.status_code == 401
