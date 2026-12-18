"""Tests for authorization-aware document retrieval."""

from unittest.mock import MagicMock
from uuid import uuid4

import chromadb
import pytest

from app.auth.resource_service import ResourceAccessDenied
from app.rag.authorized_collection import (
    AuthorizedCollection,
    normalize_document_ids,
)


DOCUMENT_A = str(uuid4())
DOCUMENT_B = str(uuid4())


@pytest.fixture
def document_collection():
    client = chromadb.EphemeralClient()

    name = f"secure-documents-{uuid4().hex}"

    collection = client.create_collection(
        name=name
    )

    collection.add(
        ids=[
            "document-a",
            "document-b",
            "legacy-document",
        ],
        documents=[
            "Authorized sales revenue report",
            "Confidential financial report",
            "Legacy unrestricted document",
        ],
        embeddings=[
            [1.0, 0.0, 0.0],
            [0.0, 1.0, 0.0],
            [0.0, 0.0, 1.0],
        ],
        metadatas=[
            {
                "source": "report.pdf",
                "resource_id": DOCUMENT_A,
            },
            {
                "source": "report.pdf",
                "resource_id": DOCUMENT_B,
            },
            {
                "source": "legacy.pdf",
            },
        ],
    )

    try:
        yield collection
    finally:
        client.delete_collection(name)


def test_document_ids_are_normalized():
    assert normalize_document_ids(
        [DOCUMENT_A, DOCUMENT_A]
    ) == frozenset({DOCUMENT_A})


@pytest.mark.parametrize(
    "permissions",
    [
        None,
        "invalid-resource-id",
        ["invalid-resource-id"],
        [123],
    ],
)
def test_invalid_authorization_context_is_denied(
    permissions,
):
    with pytest.raises(ResourceAccessDenied):
        normalize_document_ids(permissions)


def test_empty_permissions_are_denied():
    collection = MagicMock()

    with pytest.raises(ResourceAccessDenied):
        AuthorizedCollection(
            collection,
            frozenset(),
        )

    collection.get.assert_not_called()
    collection.query.assert_not_called()


def test_get_returns_only_authorized_documents(
    document_collection,
):
    collection = AuthorizedCollection(
        document_collection,
        {DOCUMENT_A},
    )

    result = collection.get()

    assert result["ids"] == ["document-a"]
    assert result["documents"] == [
        "Authorized sales revenue report"
    ]


def test_same_filename_does_not_share_permissions(
    document_collection,
):
    collection = AuthorizedCollection(
        document_collection,
        {DOCUMENT_B},
    )

    result = collection.get()

    assert result["ids"] == ["document-b"]

    assert result["metadatas"][0]["source"] == (
        "report.pdf"
    )


def test_dense_retrieval_excludes_unauthorized_document(
    document_collection,
):
    collection = AuthorizedCollection(
        document_collection,
        {DOCUMENT_A},
    )

    result = collection.query(
        query_embeddings=[
            [0.0, 1.0, 0.0]
        ],
        n_results=1,
    )

    assert result["ids"] == [
        ["document-a"]
    ]


def test_multiple_document_permissions(
    document_collection,
):
    collection = AuthorizedCollection(
        document_collection,
        {DOCUMENT_A, DOCUMENT_B},
    )

    result = collection.get()

    assert set(result["ids"]) == {
        "document-a",
        "document-b",
    }


def test_legacy_document_is_excluded(
    document_collection,
):
    collection = AuthorizedCollection(
        document_collection,
        {DOCUMENT_A, DOCUMENT_B},
    )

    result = collection.get()

    assert "legacy-document" not in result["ids"]


def test_unregistered_resource_returns_no_documents(
    document_collection,
):
    collection = AuthorizedCollection(
        document_collection,
        {str(uuid4())},
    )

    result = collection.get()

    assert result["ids"] == []


@pytest.mark.parametrize(
    "method",
    ["get", "query"],
)
def test_authorization_filter_cannot_be_overridden(
    method,
):
    collection = MagicMock()

    authorized = AuthorizedCollection(
        collection,
        {DOCUMENT_A},
    )

    with pytest.raises(ResourceAccessDenied):
        getattr(authorized, method)(
            where={
                "resource_id": DOCUMENT_B
            }
        )

    collection.get.assert_not_called()
    collection.query.assert_not_called()


def test_unauthorized_metadata_is_rejected():
    collection = MagicMock()

    collection.get.return_value = {
        "ids": ["document-b"],
        "documents": ["Confidential report"],
        "metadatas": [
            {
                "resource_id": DOCUMENT_B,
            }
        ],
    }

    authorized = AuthorizedCollection(
        collection,
        {DOCUMENT_A},
    )

    with pytest.raises(ResourceAccessDenied):
        authorized.get()


def test_unauthorized_dense_result_is_rejected():
    collection = MagicMock()

    collection.query.return_value = {
        "ids": [["document-b"]],
        "documents": [["Confidential report"]],
        "metadatas": [
            [
                {
                    "resource_id": DOCUMENT_B,
                }
            ]
        ],
    }

    authorized = AuthorizedCollection(
        collection,
        {DOCUMENT_A},
    )

    with pytest.raises(ResourceAccessDenied):
        authorized.query(
            query_embeddings=[
                [1.0, 0.0, 0.0]
            ],
            n_results=1,
        )


def test_missing_metadata_is_rejected():
    collection = MagicMock()

    collection.get.return_value = {
        "ids": ["legacy-document"],
        "documents": ["Legacy document"],
        "metadatas": [
            {"source": "legacy.pdf"}
        ],
    }

    authorized = AuthorizedCollection(
        collection,
        {DOCUMENT_A},
    )

    with pytest.raises(ResourceAccessDenied):
        authorized.get()
