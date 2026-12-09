
"""PostgreSQL authentication database and session management."""

from pathlib import Path
import os

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import URL
from sqlalchemy.orm import DeclarativeBase, sessionmaker


load_dotenv(Path(__file__).resolve().parents[3] / ".env.postgres", override=False)


class AuthBase(DeclarativeBase):
    """Base class for authentication models."""

    pass


def build_auth_database_url() -> URL:
    """Construct the authentication connection URL."""

    password = os.getenv("AUTH_OWNER_PASSWORD")

    if not password:
        raise RuntimeError(
            "AUTH_OWNER_PASSWORD is not configured"
        )

    return URL.create(
        drivername="postgresql+psycopg",
        username="auth_owner",
        password=password,
        host=os.getenv("AUTH_DB_HOST", "127.0.0.1"),
        port=int(os.getenv("AUTH_DB_PORT", "55432")),
        database=os.getenv(
            "AUTH_DB_NAME",
            "analyst_auth",
        ),
    )


auth_engine = create_engine(
    build_auth_database_url(),
    pool_pre_ping=True,
    connect_args={"connect_timeout": 5},
    pool_timeout=10,
    pool_recycle=1800,
    pool_size=5,
    max_overflow=5,
)


AuthSessionLocal = sessionmaker(
    bind=auth_engine,
    autoflush=False,
    expire_on_commit=False,
)


def get_auth_session():
    """Provide a session for future FastAPI dependencies."""

    with AuthSessionLocal() as session:
        yield session


def init_auth_db() -> None:
    """Initialize authentication tables explicitly."""

    from app.auth import models  # noqa: F401
    from app.auth import document_models  # noqa: F401

    AuthBase.metadata.create_all(
        bind=auth_engine
    )
