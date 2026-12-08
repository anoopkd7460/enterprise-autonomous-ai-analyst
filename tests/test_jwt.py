
"""
Phase 13 - JWT token tests.
"""

from datetime import datetime, timedelta, timezone

import jwt
import pytest
from jwt.exceptions import InvalidTokenError

from app.auth.jwt_service import (
    JWT_ALGORITHM,
    JWT_AUDIENCE,
    JWT_ISSUER,
    create_access_token,
    decode_access_token,
)


@pytest.fixture(autouse=True)
def jwt_test_secret(monkeypatch):
    monkeypatch.setenv(
        "JWT_SECRET_KEY",
        "test-only-signing-secret-with-more-than-32-characters",
    )


def test_valid_access_token():
    token = create_access_token("user-123")
    assert decode_access_token(token) == "user-123"


def test_empty_user_id_rejected():
    with pytest.raises(ValueError):
        create_access_token("")


def test_tampered_token_rejected():
    token = create_access_token("user-123")
    tampered = token[:-5] + "abcde"

    with pytest.raises(InvalidTokenError):
        decode_access_token(tampered)


def test_expired_token_rejected():
    from app.auth.jwt_service import get_jwt_secret

    now = datetime.now(timezone.utc)

    token = jwt.encode(
        {
            "sub": "user-123",
            "iss": JWT_ISSUER,
            "aud": JWT_AUDIENCE,
            "type": "access",
            "iat": now - timedelta(hours=2),
            "nbf": now - timedelta(hours=2),
            "exp": now - timedelta(hours=1),
        },
        get_jwt_secret(),
        algorithm=JWT_ALGORITHM,
    )

    with pytest.raises(InvalidTokenError):
        decode_access_token(token)


def test_wrong_audience_rejected():
    from app.auth.jwt_service import get_jwt_secret

    now = datetime.now(timezone.utc)

    token = jwt.encode(
        {
            "sub": "user-123",
            "iss": JWT_ISSUER,
            "aud": "different-api",
            "type": "access",
            "iat": now,
            "nbf": now,
            "exp": now + timedelta(minutes=10),
        },
        get_jwt_secret(),
        algorithm=JWT_ALGORITHM,
    )

    with pytest.raises(InvalidTokenError):
        decode_access_token(token)


def test_missing_expiration_rejected():
    from app.auth.jwt_service import get_jwt_secret

    now = datetime.now(timezone.utc)

    token = jwt.encode(
        {
            "sub": "user-123",
            "iss": JWT_ISSUER,
            "aud": JWT_AUDIENCE,
            "type": "access",
            "iat": now,
            "nbf": now,
        },
        get_jwt_secret(),
        algorithm=JWT_ALGORITHM,
    )

    with pytest.raises(InvalidTokenError):
        decode_access_token(token)
