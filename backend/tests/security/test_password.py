
"""
Phase 13 - Authentication password tests.
"""

import pytest

from app.auth.password import (
    hash_password,
    verify_password,
)


def test_password_hashing():
    password = "SecureTestPassword123!"

    hashed = hash_password(password)

    assert hashed != password
    assert hashed.startswith("$argon2")
    assert verify_password(password, hashed)


def test_wrong_password():
    hashed = hash_password(
        "SecureTestPassword123!"
    )

    assert not verify_password(
        "WrongPassword123!",
        hashed,
    )


def test_short_password():
    with pytest.raises(ValueError):
        hash_password("short")


def test_empty_hash():
    assert not verify_password(
        "SecureTestPassword123!",
        "",
    )


def test_unique_salts():
    password = "SecureTestPassword123!"

    first = hash_password(password)
    second = hash_password(password)

    assert first != second


def test_password_not_in_repr():
    from app.auth.models import User

    user = User(
        email="test@example.com",
        password_hash=hash_password(
            "SecureTestPassword123!"
        ),
    )

    assert "SecureTestPassword123!" not in repr(user)
    assert user.password_hash not in repr(user)
