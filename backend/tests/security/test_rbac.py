
"""Phase 13 - RBAC authorization tests."""

import pytest

from fastapi import HTTPException

from app.auth.models import User
from app.auth.permissions import (
    Permission,
    Role,
    has_permission,
    require_permission,
)


def make_user(role: str) -> User:
    return User(
        email="test@example.com",
        password_hash="test-only-hash",
        role=role,
    )


def test_new_user_defaults_to_viewer():
    user = make_user(Role.VIEWER.value)

    assert user.role == "viewer"


def test_admin_has_all_permissions():
    user = make_user(Role.ADMIN.value)

    for permission in Permission:
        assert has_permission(user, permission)


def test_analyst_can_run_analysis():
    user = make_user(Role.ANALYST.value)

    assert has_permission(
        user,
        Permission.RUN_ANALYSIS,
    )


def test_analyst_cannot_manage_users():
    user = make_user(Role.ANALYST.value)

    assert not has_permission(
        user,
        Permission.MANAGE_USERS,
    )


def test_viewer_cannot_run_analysis():
    user = make_user(Role.VIEWER.value)

    assert not has_permission(
        user,
        Permission.RUN_ANALYSIS,
    )


def test_unknown_role_denied():
    user = make_user("superadmin")

    for permission in Permission:
        assert not has_permission(
            user,
            permission,
        )


def test_permission_dependency_allows_admin():
    dependency = require_permission(
        Permission.MANAGE_USERS
    )

    user = make_user(Role.ADMIN.value)

    assert dependency(user) is user


def test_permission_dependency_rejects_viewer():
    dependency = require_permission(
        Permission.RUN_ANALYSIS
    )

    user = make_user(Role.VIEWER.value)

    with pytest.raises(HTTPException) as exc:
        dependency(user)

    assert exc.value.status_code == 403
