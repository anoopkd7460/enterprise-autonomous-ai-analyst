
"""Document analysis with source-aware retrieval."""

import os
from collections.abc import Collection

from app.auth.resource_service import ResourceAccessDenied
from app.rag.authorized_collection import normalize_document_ids
from app.rag.vector_store import retrieve_authorized_chunks
from app.rag.hybrid_retriever import retrieve_authorized_hybrid_chunks
from dataclasses import dataclass, field

from app.rag.loaders import load_document
from app.rag.chunking import chunk_text
from app.rag.vector_store import (
    add_chunks,
    is_source_indexed,
)
from app.rag.bm25_retriever import RetrievedChunk
from app.llm.client import chat
from app.utils.logger import get_logger


logger = get_logger(__name__)


DOC_SYSTEM_PROMPT = """
You are a business analyst.

Answer the user's question using ONLY the provided
document excerpts as context.

Rules:
- Do not invent facts or numerical values.
- Do not infer unsupported business causes.
- If evidence is insufficient, say so clearly.
- Keep the answer concise (2-4 sentences).
- Reference the supporting document findings.
- When source IDs are provided, cite the relevant
  evidence using its supplied source ID.
- Never invent a source filename or source ID.
"""


@dataclass
class DocumentAgentResult:
    question: str
    retrieved_chunks: list[str]
    answer: str

    # Default preserves the existing three-argument API.
    source_chunks: list[RetrievedChunk] = field(
        default_factory=list
    )


def is_advanced_rag_enabled() -> bool:
    """Advanced RAG is disabled by default."""

    return os.getenv(
        "ADVANCED_RAG_ENABLED",
        "false",
    ).strip().lower() in {"true", "1", "yes"}


def _retrieve_with_sources(
    question: str,
    top_k: int = 4,
    *,
    allowed_document_ids: Collection[str] | None = None,
) -> tuple[list[str], list[RetrievedChunk]]:
    """Retrieve evidence using mandatory authorization."""

    return _retrieve_authorized_with_sources(
        question,
        allowed_document_ids,
        top_k=top_k,
    )


def _retrieve_authorized_with_sources(
    question: str,
    allowed_document_ids: Collection[str] | None,
    top_k: int = 4,
) -> tuple[list[str], list[RetrievedChunk]]:
    """Retrieve document evidence within authorized resources."""

    allowed = normalize_document_ids(
        allowed_document_ids
    )

    if type(top_k) is not int or not 1 <= top_k <= 100:
        raise ValueError("Invalid retrieval limit")

    if not allowed:
        return [], []

    if not is_advanced_rag_enabled():
        return (
            retrieve_authorized_chunks(
                question,
                allowed,
                top_k=top_k,
            ),
            [],
        )

    try:
        from app.rag.reranker import rerank_chunks

        retrieval_k = min(
            max(top_k * 3, 10),
            100,
        )

        candidates = retrieve_authorized_hybrid_chunks(
            question,
            allowed,
            top_k=retrieval_k,
            candidate_k=max(retrieval_k, 10),
        )

        if not candidates:
            return [], []

        ranked = rerank_chunks(
            question,
            candidates,
            top_k=top_k,
        )

        candidate_by_id = {
            chunk.chunk_id: chunk
            for chunk in candidates
        }

        verified = []
        seen = set()

        for chunk in ranked:
            original = candidate_by_id.get(
                chunk.chunk_id
            )

            if original is None:
                raise ResourceAccessDenied(
                    "Unexpected document evidence"
                )

            if (
                original.text != chunk.text
                or original.source != chunk.source
            ):
                raise ResourceAccessDenied(
                    "Document evidence was modified"
                )

            if chunk.chunk_id not in seen:
                verified.append(original)
                seen.add(chunk.chunk_id)

        verified = verified[:top_k]

        return (
            [chunk.text for chunk in verified],
            verified,
        )

    except ResourceAccessDenied:
        raise

    except Exception as exc:
        logger.warning(
            "Authorized hybrid retrieval failed (%s). "
            "Using authorized dense retrieval.",
            type(exc).__name__,
        )

        return (
            retrieve_authorized_chunks(
                question,
                allowed,
                top_k=top_k,
            ),
            [],
        )


def retrieve_document_context(
    question: str,
    top_k: int = 4,
    *,
    allowed_document_ids: Collection[str] | None = None,
) -> list[str]:
    """Return authorized document excerpts."""

    texts, _ = _retrieve_with_sources(
        question,
        top_k=top_k,
        allowed_document_ids=allowed_document_ids,
    )

    return texts


def index_document(
    path: str,
    source_name: str | None = None,
):
    """Index a document if its source is not indexed."""

    source_name = source_name or path

    if is_source_indexed(source_name):
        logger.info(
            "%s already indexed, skipping.",
            source_name,
        )
        return

    text = load_document(path)
    chunks = chunk_text(text)

    add_chunks(
        chunks,
        source=source_name,
    )


def answer_question(
    question: str,
    *,
    allowed_document_ids: Collection[str] | None = None,
) -> DocumentAgentResult:
    """Generate an answer while preserving available evidence."""

    chunks, source_chunks = _retrieve_with_sources(
        question,
        top_k=4,
        allowed_document_ids=allowed_document_ids,
    )

    if not chunks:
        return DocumentAgentResult(
            question=question,
            retrieved_chunks=[],
            answer=(
                "No accessible document evidence found "
                "to answer this question."
            ),
            source_chunks=[],
        )

    if source_chunks:
        context_parts = []

        for chunk in source_chunks:
            context_parts.append(
                f"Source ID: {chunk.chunk_id}\n"
                f"Source Document: {chunk.source}\n"
                f"Excerpt:\n{chunk.text}"
            )

        context = "\n\n---\n\n".join(context_parts)

    else:
        context = "\n\n---\n\n".join(chunks)

    prompt = (
        f"Document excerpts:\n{context}\n\n"
        f"Question: {question}\n\n"
        "Answer:"
    )

    answer = chat(
        DOC_SYSTEM_PROMPT,
        prompt,
    )

    return DocumentAgentResult(
        question=question,
        retrieved_chunks=chunks,
        answer=answer,
        source_chunks=source_chunks,
    )
