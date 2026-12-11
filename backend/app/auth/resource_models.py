
"""
Phase 13 - Task 5: Resource ownership and access models.

These tables live only in analyst_auth.

They do not belong to the SQL Agent's business database.
"""

from enum import Enum
from uuid import uuid4

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.auth.auth_db import AuthBase
from app.auth import models  # noqa: F401


class ResourceType(str, Enum):
    SOURCE = "source"
    SQL_TABLE = "sql_table"
    DOCUMENT = "document"
    DATASET = "dataset"


class Resource(AuthBase):
    """A protected business resource."""

    __tablename__ = "resources"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid4()),
    )

    resource_type: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
    )

    resource_key: Mapped[str] = mapped_column(
        String(512),
        nullable=False,
    )

    owner_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    __table_args__ = (
        UniqueConstraint(
            "resource_type",
            "resource_key",
            name="uq_resource_identity",
        ),
        CheckConstraint(
            "resource_type IN "
            "('sql_table', 'document', 'dataset', 'source')",
            name="ck_resource_type",
        ),
    )


class ResourceGrant(AuthBase):
    """An explicit read-access grant for another user."""

    __tablename__ = "resource_grants"

    id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid4()),
    )

    resource_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey(
            "resources.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey(
            "users.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )

    __table_args__ = (
        UniqueConstraint(
            "resource_id",
            "user_id",
            name="uq_resource_user_grant",
        ),
    )


class BusinessSource(AuthBase):
    """Immutable scope with rotatable encrypted connection configuration."""

    __tablename__ = "business_sources"

    id: Mapped[str] = mapped_column(
        ForeignKey("resources.id", ondelete="CASCADE"), primary_key=True
    )
    encrypted: Mapped[str] = mapped_column(String, nullable=False)
    enabled: Mapped[bool] = mapped_column(default=True, nullable=False)
