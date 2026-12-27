
"""
Phase 13 - Authentication dependencies.
"""

from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jwt.exceptions import InvalidTokenError
from sqlalchemy.orm import Session

from app.auth.auth_db import get_auth_session
from app.auth.jwt_service import decode_access_token
from app.auth.models import User


oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/api/v1/auth/token"
)


def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    session: Annotated[
        Session,
        Depends(get_auth_session),
    ],
) -> User:
    """Resolve the authenticated, active user."""

    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        user_id = decode_access_token(token)
    except InvalidTokenError:
        raise unauthorized

    user = session.get(User, user_id)

    if user is None or not user.is_active:
        raise unauthorized

    return user
