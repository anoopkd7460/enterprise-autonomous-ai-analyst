"""Tests for resource-aware document indexing and retrieval."""

from unittest.mock import MagicMock
from uuid import uuid4

import chromadb
from chromadb.api.types import EmbeddingFunction
import pytest

from app.auth.resource_service import ResourceAccessDenied
from app.rag.vector_store import (
    add_resource_chunks,
    is_resource_indexed,
    retrieve_authorized_chunks,
)


DOCUMENT_A = str(uuid4())
DOCUMENT_B = str(uuid4())


class DeterministicEmbeddingFunction(EmbeddingFunction):
    """Deterministic embeddings for isolated retrieval tests."""

    def __init__(self):
        pass

    def __call__(self, input):
        return [
            [1.0, 0.0, 0.0]
            if "sales" in text.lower()
            else [0.0, 1.0, 0.0]
            for text in input
        ]

    def embed_query(self, input):
        return self(input)

    @staticmethod
    def name():
        return "deterministic-test-embedding"

    def get_config(self):
        return {}

    @staticmethod
    def build_from_config(config):
        return DeterministicEmbeddingFunction()


@pytest.fixture
def isolated_collection():
    client = chromadb.EphemeralClient()

    name = f"resource-indexing-{uuid4().hex}"

    target = client.create_collection(
        name=name,
        embedding_function=DeterministicEmbeddingFunction(),
    )

    try:
        yield target
    finally:
        client.delete_collection(name)


def test_resource_chunks_have_unique_ids(
    isolated_collection,
):
    result = add_resource_chunks(
        DOCUMENT_A,
        "report.pdf",
        ["sales revenue", "sales growth"],
        target_collection=isolated_collection,
    )

    assert result == 2

    records = isolated_collection.get()

    assert set(records["ids"]) == {
        f"{DOCUMENT_A}:0",
        f"{DOCUMENT_A}:1",
    }


def test_resource_metadata_is_preserved(
    isolated_collection,
):
    add_resource_chunks(
        DOCUMENT_A,
        "report.pdf",
        ["sales report"],
        target_collection=isolated_collection,
    )

    records = isolated_collection.get()

    assert records["metadatas"][0] == {
        "resource_id": DOCUMENT_A,
        "source": "report.pdf",
        "chunk_index": 0,
    }


def test_same_filename_creates_independent_resources(
    isolated_collection,
):
    add_resource_chunks(
        DOCUMENT_A,
        "report.pdf",
        ["sales report"],
        target_collection=isolated_collection,
    )

    add_resource_chunks(
        DOCUMENT_B,
        "report.pdf",
        ["confidential financial report"],
        target_collection=isolated_collection,
    )

    assert isolated_collection.count() == 2

    records = isolated_collection.get()

    assert set(records["ids"]) == {
        f"{DOCUMENT_A}:0",
        f"{DOCUMENT_B}:0",
    }


def test_duplicate_resource_indexing_is_rejected(
    isolated_collection,
):
    add_resource_chunks(
        DOCUMENT_A,
        "report.pdf",
        ["original sales report"],
        target_collection=isolated_collection,
    )

    with pytest.raises(
        ValueError,
        match="already indexed",
    ):
        add_resource_chunks(
            DOCUMENT_A,
            "report.pdf",
            ["replacement report"],
            target_collection=isolated_collection,
        )

    records = isolated_collection.get()

    assert records["documents"] == [
        "original sales report"
    ]


def test_resource_index_status(
    isolated_collection,
):
    assert not is_resource_indexed(
        DOCUMENT_A,
        target_collection=isolated_collection,
    )

    add_resource_chunks(
        DOCUMENT_A,
        "report.pdf",
        ["sales report"],
        target_collection=isolated_collection,
    )

    assert is_resource_indexed(
        DOCUMENT_A,
        target_collection=isolated_collection,
    )

    assert not is_resource_indexed(
        DOCUMENT_B,
        target_collection=isolated_collection,
    )


def test_invalid_resource_id_is_denied():
    target = MagicMock()

    with pytest.raises(ResourceAccessDenied):
        add_resource_chunks(
            "invalid-resource-id",
            "report.pdf",
            ["sales report"],
            target_collection=target,
        )

    target.add.assert_not_called()


@pytest.mark.parametrize(
    "chunks",
    [
        [],
        [""],
        ["   "],
        [None],
        [123],
    ],
)
def test_invalid_chunks_are_rejected(chunks):
    target = MagicMock()

    with pytest.raises(ValueError):
        add_resource_chunks(
            DOCUMENT_A,
            "report.pdf",
            chunks,
            target_collection=target,
        )

    target.add.assert_not_called()


def test_authorized_dense_retrieval(
    isolated_collection,
):
    add_resource_chunks(
        DOCUMENT_A,
        "report.pdf",
        ["sales revenue report"],
        target_collection=isolated_collection,
    )

    add_resource_chunks(
        DOCUMENT_B,
        "report.pdf",
        ["confidential financial report"],
        target_collection=isolated_collection,
    )

    result = retrieve_authorized_chunks(
        "financial report",
        {DOCUMENT_A},
        top_k=1,
        target_collection=isolated_collection,
    )

    assert result == ["sales revenue report"]


def test_empty_permissions_return_no_chunks():
    target = MagicMock()

    result = retrieve_authorized_chunks(
        "sales report",
        frozenset(),
        target_collection=target,
    )

    assert result == []

    target.query.assert_not_called()


def test_missing_permissions_are_denied():
    target = MagicMock()

    with pytest.raises(ResourceAccessDenied):
        retrieve_authorized_chunks(
            "sales report",
            None,
            target_collection=target,
        )

    target.query.assert_not_called()


def test_legacy_chunks_are_excluded(
    isolated_collection,
):
    isolated_collection.add(
        ids=["legacy-document"],
        documents=["legacy confidential information"],
        metadatas=[
            {"source": "legacy.pdf"}
        ],
        embeddings=[
            [0.0, 1.0, 0.0]
        ],
    )

    add_resource_chunks(
        DOCUMENT_A,
        "report.pdf",
        ["sales report"],
        target_collection=isolated_collection,
    )

    result = retrieve_authorized_chunks(
        "confidential information",
        {DOCUMENT_A},
        top_k=1,
        target_collection=isolated_collection,
    )

    assert result == ["sales report"]
