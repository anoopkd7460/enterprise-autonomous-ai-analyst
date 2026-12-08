
"""
Phase 13 - JWT access token service.
"""

from pathlib import Path
import os
from datetime import datetime, timedelta, timezone

import jwt
from jwt.exceptions import InvalidTokenError

from dotenv import load_dotenv


load_dotenv(Path(__file__).resolve().parents[3] / ".env.postgres", override=False)

JWT_ALGORITHM = "HS256"
JWT_ISSUER = "enterprise-ai-analyst"
JWT_AUDIENCE = "enterprise-ai-analyst-api"
ACCESS_TOKEN_MINUTES = 30


def get_jwt_secret() -> str:
    """Require a strong signing secret."""

    secret = os.getenv("JWT_SECRET_KEY", "")

    if len(secret) < 32:
        raise RuntimeError(
            "JWT_SECRET_KEY must contain at least 32 characters"
        )

    return secret


def create_access_token(user_id: str) -> str:
    """Create a signed, expiring user access token."""

    if not user_id:
        raise ValueError("User ID is required")

    now = datetime.now(timezone.utc)

    payload = {
        "sub": user_id,
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "iat": now,
        "nbf": now,
        "exp": now + timedelta(
            minutes=ACCESS_TOKEN_MINUTES
        ),
        "type": "access",
    }

    return jwt.encode(
        payload,
        get_jwt_secret(),
        algorithm=JWT_ALGORITHM,
    )


def decode_access_token(token: str) -> str:
    """
    Verify the access token.

    Returns its user ID if valid.
    Raises InvalidTokenError for invalid tokens.
    """

    payload = jwt.decode(
        token,
        get_jwt_secret(),
        algorithms=[JWT_ALGORITHM],
        issuer=JWT_ISSUER,
        audience=JWT_AUDIENCE,
        options={
            "require": [
                "sub",
                "iss",
                "aud",
                "iat",
                "nbf",
                "exp",
                "type",
            ]
        },
    )

    user_id = payload.get("sub")

    if (
        not isinstance(user_id, str)
        or not user_id
        or payload.get("type") != "access"
    ):
        raise InvalidTokenError(
            "Invalid access token claims"
        )

    return user_id
