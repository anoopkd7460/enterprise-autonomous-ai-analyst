"""Authorization tests for document analysis and fallback."""

from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.agents import document_agent
from app.auth.resource_service import ResourceAccessDenied
from app.rag import reranker
from app.rag.bm25_retriever import RetrievedChunk


DOCUMENT_ID = str(uuid4())
ALLOWED = frozenset({DOCUMENT_ID})


@pytest.fixture
def retrieval_mocks(monkeypatch):
    dense = MagicMock(
        return_value=["Authorized dense context"]
    )

    legacy = MagicMock(
        side_effect=AssertionError(
            "Unrestricted retrieval must not run"
        )
    )

    chunk = RetrievedChunk(
        chunk_id=f"{DOCUMENT_ID}:0",
        text="Authorized sales report",
        source="sales.pdf",
    )

    hybrid = MagicMock(
        return_value=[chunk]
    )

    ranking = MagicMock(
        return_value=[chunk]
    )

    monkeypatch.setattr(
        document_agent,
        "retrieve_authorized_chunks",
        dense,
    )

    monkeypatch.setattr(
        document_agent,
        "retrieve_authorized_hybrid_chunks",
        hybrid,
    )

    from app.rag import vector_store

    monkeypatch.setattr(
        vector_store,
        "retrieve_relevant_chunks",
        legacy,
    )

    monkeypatch.setattr(
        reranker,
        "rerank_chunks",
        ranking,
    )

    return dense, hybrid, ranking, legacy


def test_standard_retrieval_preserves_permissions(
    monkeypatch,
    retrieval_mocks,
):
    dense, hybrid, _, legacy = retrieval_mocks

    monkeypatch.setenv(
        "ADVANCED_RAG_ENABLED",
        "false",
    )

    texts, sources = (
        document_agent._retrieve_authorized_with_sources(
            "sales revenue",
            ALLOWED,
        )
    )

    assert texts == ["Authorized dense context"]
    assert sources == []

    dense.assert_called_once_with(
        "sales revenue",
        ALLOWED,
        top_k=4,
    )

    hybrid.assert_not_called()
    legacy.assert_not_called()


def test_advanced_retrieval_preserves_permissions(
    monkeypatch,
    retrieval_mocks,
):
    dense, hybrid, ranking, legacy = retrieval_mocks

    monkeypatch.setenv(
        "ADVANCED_RAG_ENABLED",
        "true",
    )

    texts, sources = (
        document_agent._retrieve_authorized_with_sources(
            "sales revenue",
            ALLOWED,
        )
    )

    assert texts == ["Authorized sales report"]
    assert len(sources) == 1

    assert hybrid.call_args.args[1] == ALLOWED

    ranking.assert_called_once()
    dense.assert_not_called()
    legacy.assert_not_called()


def test_fallback_uses_same_permissions(
    monkeypatch,
    retrieval_mocks,
):
    dense, _, ranking, legacy = retrieval_mocks

    monkeypatch.setenv(
        "ADVANCED_RAG_ENABLED",
        "true",
    )

    ranking.side_effect = RuntimeError(
        "Reranking unavailable"
    )

    texts, sources = (
        document_agent._retrieve_authorized_with_sources(
            "sales revenue",
            ALLOWED,
        )
    )

    assert texts == ["Authorized dense context"]
    assert sources == []

    dense.assert_called_once_with(
        "sales revenue",
        ALLOWED,
        top_k=4,
    )

    legacy.assert_not_called()


def test_access_denial_never_triggers_fallback(
    monkeypatch,
    retrieval_mocks,
):
    dense, hybrid, _, legacy = retrieval_mocks

    monkeypatch.setenv(
        "ADVANCED_RAG_ENABLED",
        "true",
    )

    hybrid.side_effect = ResourceAccessDenied(
        "Document access denied"
    )

    with pytest.raises(ResourceAccessDenied):
        document_agent._retrieve_authorized_with_sources(
            "financial report",
            ALLOWED,
        )

    dense.assert_not_called()
    legacy.assert_not_called()


@pytest.mark.parametrize(
    "enabled",
    ["true", "false"],
)
def test_empty_permissions_never_retrieve(
    monkeypatch,
    retrieval_mocks,
    enabled,
):
    dense, hybrid, ranking, legacy = retrieval_mocks

    monkeypatch.setenv(
        "ADVANCED_RAG_ENABLED",
        enabled,
    )

    result = (
        document_agent._retrieve_authorized_with_sources(
            "sales revenue",
            frozenset(),
        )
    )

    assert result == ([], [])

    dense.assert_not_called()
    hybrid.assert_not_called()
    ranking.assert_not_called()
    legacy.assert_not_called()


def test_missing_authorization_is_denied(
    retrieval_mocks,
):
    dense, hybrid, _, legacy = retrieval_mocks

    with pytest.raises(ResourceAccessDenied):
        document_agent._retrieve_authorized_with_sources(
            "sales revenue",
            None,
        )

    dense.assert_not_called()
    hybrid.assert_not_called()
    legacy.assert_not_called()


def test_reranker_cannot_introduce_new_evidence(
    monkeypatch,
    retrieval_mocks,
):
    dense, _, ranking, legacy = retrieval_mocks

    monkeypatch.setenv(
        "ADVANCED_RAG_ENABLED",
        "true",
    )

    ranking.return_value = [
        RetrievedChunk(
            chunk_id="unauthorized-chunk",
            text="Confidential document",
            source="private.pdf",
        )
    ]

    with pytest.raises(ResourceAccessDenied):
        document_agent._retrieve_authorized_with_sources(
            "sales revenue",
            ALLOWED,
        )

    dense.assert_not_called()
    legacy.assert_not_called()


def test_reranker_cannot_modify_evidence(
    monkeypatch,
    retrieval_mocks,
):
    dense, _, ranking, legacy = retrieval_mocks

    monkeypatch.setenv(
        "ADVANCED_RAG_ENABLED",
        "true",
    )

    ranking.return_value = [
        RetrievedChunk(
            chunk_id=f"{DOCUMENT_ID}:0",
            text="Modified confidential text",
            source="sales.pdf",
        )
    ]

    with pytest.raises(ResourceAccessDenied):
        document_agent._retrieve_authorized_with_sources(
            "sales revenue",
            ALLOWED,
        )

    dense.assert_not_called()
    legacy.assert_not_called()


def test_empty_permissions_never_call_llm(
    monkeypatch,
    retrieval_mocks,
):
    llm = MagicMock()

    monkeypatch.setattr(
        document_agent,
        "chat",
        llm,
    )

    result = document_agent.answer_question(
        "Show confidential records",
        allowed_document_ids=frozenset(),
    )

    assert result.retrieved_chunks == []
    assert result.source_chunks == []

    llm.assert_not_called()


def test_llm_receives_only_authorized_evidence(
    monkeypatch,
    retrieval_mocks,
):
    monkeypatch.setenv(
        "ADVANCED_RAG_ENABLED",
        "true",
    )

    llm = MagicMock(
        return_value="Sales evidence reviewed."
    )

    monkeypatch.setattr(
        document_agent,
        "chat",
        llm,
    )

    result = document_agent.answer_question(
        "Explain sales revenue",
        allowed_document_ids=ALLOWED,
    )

    assert result.answer == "Sales evidence reviewed."

    assert result.retrieved_chunks == [
        "Authorized sales report"
    ]

    prompt = llm.call_args.args[1]

    assert "Authorized sales report" in prompt
    assert f"{DOCUMENT_ID}:0" in prompt
    assert "sales.pdf" in prompt
