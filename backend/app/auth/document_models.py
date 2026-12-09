from datetime import datetime

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from app.auth.auth_db import AuthBase
from app.auth.models import utc_now


class DocumentCleanupJob(AuthBase):
    """Durable record of pending document storage cleanup."""

    __tablename__ = "document_cleanup_jobs"

    resource_id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )