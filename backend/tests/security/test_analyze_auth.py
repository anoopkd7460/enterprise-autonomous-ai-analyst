
"""
Authentication and authorization tests
for the AI analysis endpoint.
"""

from fastapi.testclient import TestClient

from app.api.main import app
from app.auth.dependencies import get_current_user
from app.auth.models import User


def test_analyze_rejects_missing_token():
    """Anonymous requests must be rejected."""

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/analyze",
            data={
                "question": "Show total sales revenue"
            },
        )

    assert response.status_code == 401


def test_analyze_rejects_invalid_token():
    """Invalid bearer tokens must be rejected."""

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/analyze",
            data={
                "question": "Show total sales revenue"
            },
            headers={
                "Authorization": "Bearer invalid-token"
            },
        )

    assert response.status_code == 401


def test_health_endpoint_remains_public():
    """Health checks must remain accessible."""

    with TestClient(app) as client:
        response = client.get(
            "/api/v1/health"
        )

    assert response.status_code == 200


def test_viewer_cannot_run_analysis():
    """A Viewer must not execute AI analysis."""

    viewer = User(
        id="00000000-0000-4000-8000-000000000002",
        email="viewer@example.invalid",
        password_hash="test-only-hash",
        role="viewer",
        is_active=True,
    )

    previous = app.dependency_overrides.get(
        get_current_user
    )

    app.dependency_overrides[get_current_user] = (
        lambda: viewer
    )

    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/v1/analyze",
                data={
                    "question": "Show total sales revenue"
                },
            )

        assert response.status_code == 403

    finally:
        if previous is None:
            app.dependency_overrides.pop(
                get_current_user,
                None,
            )
        else:
            app.dependency_overrides[get_current_user] = (
                previous
            )
