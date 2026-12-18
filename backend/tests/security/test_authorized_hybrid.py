"""Tests for resource-aware sparse and hybrid retrieval."""

from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.auth.resource_service import ResourceAccessDenied
from app.rag.authorized_collection import AuthorizedCollection
from app.rag.bm25_retriever import load_chroma_chunks
from app.rag.hybrid_retriever import (
    retrieve_authorized_hybrid_chunks,
)


DOCUMENT_A = str(uuid4())
DOCUMENT_B = str(uuid4())


@pytest.fixture
def collection():
    target = MagicMock()

    target.get.side_effect = lambda **kwargs: {
        "ids": ["allowed-chunk"]
        if kwargs.get("offset", 0) == 0
        else [],
        "documents": [
            "Authorized sales revenue report"
        ]
        if kwargs.get("offset", 0) == 0
        else [],
        "metadatas": [
            {
                "resource_id": DOCUMENT_A,
                "source": "sales.pdf",
            }
        ]
        if kwargs.get("offset", 0) == 0
        else [],
    }

    target.query.return_value = {
        "ids": [["allowed-chunk"]],
        "documents": [
            ["Authorized sales revenue report"]
        ],
        "metadatas": [
            [
                {
                    "resource_id": DOCUMENT_A,
                    "source": "sales.pdf",
                }
            ]
        ],
        "distances": [[0.1]],
    }

    return target


def test_bm25_corpus_uses_authorization_filter(
    collection,
):
    authorized = AuthorizedCollection(
        collection,
        {DOCUMENT_A},
    )

    chunks = load_chroma_chunks(
        authorized
    )

    assert len(chunks) == 1
    assert chunks[0].source == "sales.pdf"

    for call in collection.get.call_args_list:

        assert call.kwargs["where"] == {
            "resource_id": {
                "$in": [DOCUMENT_A]
            }
        }


def test_hybrid_retrieval_filters_both_retrievers(
    collection,
):
    results = retrieve_authorized_hybrid_chunks(
        "sales revenue",
        {DOCUMENT_A},
        top_k=1,
        candidate_k=2,
        target_collection=collection,
    )

    assert len(results) == 1

    collection.get.assert_called()
    collection.query.assert_called()

    expected_filter = {
        "resource_id": {
            "$in": [DOCUMENT_A]
        }
    }

    for call in collection.get.call_args_list:
        assert call.kwargs["where"] == expected_filter

    assert (
        collection.query.call_args.kwargs["where"]
        == expected_filter
    )


def test_empty_permissions_never_load_corpus():
    target = MagicMock()

    result = retrieve_authorized_hybrid_chunks(
        "sales report",
        frozenset(),
        target_collection=target,
    )

    assert result == []

    target.get.assert_not_called()
    target.query.assert_not_called()


def test_missing_permissions_are_denied():
    target = MagicMock()

    with pytest.raises(ResourceAccessDenied):
        retrieve_authorized_hybrid_chunks(
            "sales report",
            None,
            target_collection=target,
        )

    target.get.assert_not_called()
    target.query.assert_not_called()


def test_unauthorized_sparse_result_is_denied(
    collection,
):
    collection.get.side_effect = None

    collection.get.return_value = {
        "ids": ["private-chunk"],
        "documents": ["Confidential financial report"],
        "metadatas": [
            {
                "resource_id": DOCUMENT_B,
                "source": "finance.pdf",
            }
        ],
    }

    with pytest.raises(ResourceAccessDenied):
        retrieve_authorized_hybrid_chunks(
            "financial report",
            {DOCUMENT_A},
            target_collection=collection,
        )

    collection.query.assert_not_called()


def test_unauthorized_dense_result_is_denied(
    collection,
):
    collection.query.return_value = {
        "ids": [["private-chunk"]],
        "documents": [
            ["Confidential financial report"]
        ],
        "metadatas": [
            [
                {
                    "resource_id": DOCUMENT_B,
                    "source": "finance.pdf",
                }
            ]
        ],
        "distances": [[0.1]],
    }

    with pytest.raises(ResourceAccessDenied):
        retrieve_authorized_hybrid_chunks(
            "financial report",
            {DOCUMENT_A},
            target_collection=collection,
        )


@pytest.mark.parametrize(
    "top_k,candidate_k",
    [
        (0, 10),
        (-1, 10),
        (101, 200),
        (4, 2),
        (4, 501),
    ],
)
def test_invalid_retrieval_limits_are_rejected(
    top_k,
    candidate_k,
):
    target = MagicMock()

    with pytest.raises(ValueError):
        retrieve_authorized_hybrid_chunks(
            "sales report",
            {DOCUMENT_A},
            top_k=top_k,
            candidate_k=candidate_k,
            target_collection=target,
        )

    target.get.assert_not_called()
    target.query.assert_not_called()
