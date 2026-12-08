"""FastAPI dependencies for SQL resource authorization."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.auth.auth_db import get_auth_session
from app.auth.dependencies import get_current_user
from app.auth.models import User
from app.auth.sql_access import get_authorized_sql_tables


def get_allowed_sql_tables(
    current_user: Annotated[
        User,
        Depends(get_current_user),
    ],
    session: Annotated[
        Session,
        Depends(get_auth_session),
    ],
) -> frozenset[str]:
    """Resolve authorized tables for the current request."""

    return get_authorized_sql_tables(
        session,
        current_user,
    )
