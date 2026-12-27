
"""
Phase 13 - OAuth2-compatible authentication routes.
"""

from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status,
)
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth.auth_db import get_auth_session
from app.auth.dependencies import get_current_user
from app.auth.jwt_service import create_access_token
from app.auth.models import User
from app.auth.password import (
    hash_password,
    verify_password,
)
from app.auth.user_service import (
    get_user_by_email,
)


router = APIRouter(
    prefix="/api/v1/auth",
    tags=["Authentication"],
)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserResponse(BaseModel):
    id: str
    email: str
    is_active: bool
    role: str


# Used to reduce timing differences between an unknown
# user and an incorrect password.
DUMMY_PASSWORD_HASH = hash_password(
    "InternalDummyPassword123!"
)


@router.post(
    "/token",
    response_model=TokenResponse,
)
def login(
    form: Annotated[
        OAuth2PasswordRequestForm,
        Depends(),
    ],
    session: Annotated[
        Session,
        Depends(get_auth_session),
    ],
) -> TokenResponse:
    """Validate credentials and issue a JWT."""

    invalid_credentials = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Incorrect email or password",
        headers={"WWW-Authenticate": "Bearer"},
    )

    try:
        user = get_user_by_email(
            session,
            form.username,
        )
    except (ValueError, TypeError):
        user = None

    stored_hash = (
        user.password_hash
        if user is not None
        else DUMMY_PASSWORD_HASH
    )

    valid_password = verify_password(
        form.password,
        stored_hash,
    )

    if (
        user is None
        or not valid_password
        or not user.is_active
    ):
        raise invalid_credentials

    return TokenResponse(
        access_token=create_access_token(user.id),
    )


@router.get(
    "/me",
    response_model=UserResponse,
)
def read_current_user(
    current_user: Annotated[
        User,
        Depends(get_current_user),
    ],
) -> UserResponse:
    """Return the authenticated user's profile."""

    return UserResponse(
        id=current_user.id,
        email=current_user.email,
        is_active=current_user.is_active,
        role=current_user.role,
    )
