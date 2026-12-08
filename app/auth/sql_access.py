"""Resolve authorized SQL tables."""

from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.resource_models import ResourceType
from app.auth.resource_service import (
    get_authorized_resource_identifiers,
)
from app.security.sql_execution import normalize_allowed_tables


def get_authorized_sql_tables(
    session: Session,
    user: User,
) -> frozenset[str]:
    """Return SQL tables the authenticated user may read."""

    table_keys = get_authorized_resource_identifiers(
        session,
        user,
        ResourceType.SQL_TABLE,
    )

    if not table_keys:
        return frozenset()

    return normalize_allowed_tables(table_keys)
