"""
Phase 13 - Internal user management service.
"""

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.password import hash_password


def normalize_email(email: str) -> str:
    """Normalize the user email for storage."""

    if not isinstance(email, str):
        raise TypeError("Email must be a string")

    normalized = email.strip().lower()

    if (not normalized or len(normalized) > 254
        or normalized.count("@") != 1
        or any(ch.isspace() for ch in normalized)):
        raise ValueError("Invalid email address")

    local, domain = normalized.split("@")

    if not local or not domain or "." not in domain:
        raise ValueError("Invalid email address")

    return normalized


def get_user_by_email(session: Session, email:str,) -> User | None:
    """Get user by normalized email."""

    normalized = normalize_email(email)

    return session.scalar(
    select(User).where(
        User.email == normalized
    )
)

def create_user(
    session: Session,
    email: str,
    password: str,
    *,
    role: str = "viewer",
) -> User:
    """Create an internally provisioned user."""

    if role not in {"admin", "analyst", "viewer"}:
        raise ValueError("Invalid user role")

    normalized = normalize_email(email)

    if get_user_by_email(session, normalized):
        raise ValueError("User already exists")

    user = User(
        email=normalized,
        password_hash=hash_password(password),
        is_active=True,
        role=role,
    )

    session.add(user)

    try:
        session.commit()
        session.refresh(user)

    except IntegrityError as exc:
        session.rollback()
        raise ValueError("User already exists") from exc
    return user
