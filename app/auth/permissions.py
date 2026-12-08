
"""
Phase 13 - Role-Based Access Control policies.

Role permissions are enforced by trusted Python code,
not by user input or LLM-generated decisions.
"""

from enum import Enum
from typing import Annotated

from fastapi import Depends, HTTPException, status

from app.auth.dependencies import get_current_user
from app.auth.models import User


class Role(str, Enum):
    ADMIN = "admin"
    ANALYST = "analyst"
    VIEWER = "viewer"


class Permission(str, Enum):
    VIEW_RESULTS = "view_results"
    RUN_ANALYSIS = "run_analysis"
    MANAGE_USERS = "manage_users"
    MANAGE_RESOURCES = "manage_resources"


ROLE_PERMISSIONS = {
    Role.ADMIN: frozenset(Permission),
    Role.ANALYST: frozenset({
        Permission.VIEW_RESULTS,
        Permission.RUN_ANALYSIS,
    }),
    Role.VIEWER: frozenset({
        Permission.VIEW_RESULTS,
    }),
}


def has_permission(
    user: User,
    permission: Permission,
) -> bool:
    """Check a user's role against the permission matrix."""

    try:
        role = Role(user.role)
    except (ValueError, AttributeError, TypeError):
        return False

    return permission in ROLE_PERMISSIONS.get(
        role,
        frozenset(),
    )


def require_permission(permission: Permission):
    """
    Create a reusable FastAPI authorization dependency.

    Example:
        Depends(require_permission(Permission.RUN_ANALYSIS))
    """

    def check_access(
        current_user: Annotated[
            User,
            Depends(get_current_user),
        ],
    ) -> User:
        if not has_permission(current_user, permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )

        return current_user

    return check_access
