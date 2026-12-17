"""Private, authorization-scoped document retrieval."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.api.vedaro_private import Context, authorize_service
from app.rag.hybrid_retriever import (
    retrieve_authorized_hybrid_chunks,
)

router = APIRouter(
    prefix="/private/vedaro",
    dependencies=[Depends(authorize_service)],
)


class RetrievalRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    context: Context
    question: str = Field(min_length=1, max_length=2000)
    document_ids: list[UUID] = Field(max_length=50)
    top_k: Annotated[int, Field(ge=1, le=5)] = 4


@router.post("/retrieve")
def retrieve(payload: RetrievalRequest):
    allowed = frozenset(
        str(document_id)
        for document_id in payload.document_ids
    )

    if not allowed:
        return {
            "context": payload.context.model_dump(mode="json"),
            "evidence": [],
        }

    try:
        chunks = retrieve_authorized_hybrid_chunks(
            question=payload.question,
            allowed_document_ids=allowed,
            top_k=payload.top_k,
            candidate_k=10,
        )

        if any(chunk.resource_id not in allowed for chunk in chunks):
            raise ValueError("Unauthorized evidence")

        evidence = [
            {
                "resource_id": chunk.resource_id,
                "chunk_id": chunk.chunk_id,
                "source": chunk.source,
                "text": chunk.text[:2500],
            }
            for chunk in chunks
        ]

    except Exception:
        raise HTTPException(
            503, "Document retrieval unavailable"
        ) from None

    return {
        "context": payload.context.model_dump(mode="json"),
        "evidence": evidence,
    }