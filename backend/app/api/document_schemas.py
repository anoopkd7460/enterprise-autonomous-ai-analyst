from typing import Literal

from pydantic import BaseModel, Field


class DocumentMetadata(BaseModel):

    resource_id: str

    filename: str | None = None

    status: Literal[
        "available",
        "unavailable",
    ]

    access: Literal[
        "owner",
        "granted",
    ]

    can_delete: bool


class DocumentListResponse(BaseModel):

    documents: list[DocumentMetadata]

    limit: int = Field(
        ge=1,
        le=50,
    )

    offset: int = Field(ge=0)

    has_more: bool


class DocumentDeleteResponse(BaseModel):

    resource_id: str

    status: Literal[
        "deleted",
        "cleanup_pending",
    ]