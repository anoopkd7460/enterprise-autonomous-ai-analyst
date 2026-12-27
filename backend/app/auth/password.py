
"""
Phase 13 - Password hashing and verification.
"""

from pwdlib import PasswordHash


password_hasher = PasswordHash.recommended()


def hash_password(password: str) -> str:
    """Hash a password using Argon2."""

    if not isinstance(password, str):
        raise TypeError("Password must be a string")

    if len(password) < 12:
        raise ValueError(
            "Password must contain at least 12 characters"
        )

    if len(password) > 1024:
        raise ValueError(
            "Password exceeds maximum length"
        )

    return password_hasher.hash(password)


def verify_password(
    password: str,
    stored_hash: str,
) -> bool:
    """Verify plaintext against a stored hash."""

    if not isinstance(password, str):
        return False

    if not isinstance(stored_hash, str) or not stored_hash:
        return False

    try:
        return password_hasher.verify(
            password,
            stored_hash,
        )
    except (ValueError, TypeError):
        return False
