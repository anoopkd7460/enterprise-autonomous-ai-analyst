"""Integration tests for document ingestion and resource isolation."""

from uuid import uuid4

import chromadb
import pandas as pd
import pytest
from sqlalchemy.orm import Session

from app.auth.auth_db import auth_engine
from app.auth.models import User
from app.auth.resource_models import (
    Resource,
    ResourceGrant,
    ResourceType,
)
from app.auth.resource_service import (
    get_authorized_resource_identifiers,
)
from app.rag.authorized_collection import AuthorizedCollection
from app.rag.hybrid_retriever import (
    retrieve_authorized_hybrid_chunks,
)
from app.rag.vector_store import retrieve_authorized_chunks
from app.services.document_service import ingest_document
from test_resource_indexing import DeterministicEmbeddingFunction


@pytest.fixture
def ingestion_environment(tmp_path):
    client = chromadb.EphemeralClient()

    collection_name = (
        f"ingestion-integration-{uuid4().hex}"
    )

    collection = client.create_collection(
        name=collection_name,
        embedding_function=DeterministicEmbeddingFunction(),
    )

    try:
        with auth_engine.connect() as connection:
            transaction = connection.begin()

            session = Session(
                bind=connection,
                autoflush=False,
                expire_on_commit=False,
                join_transaction_mode="create_savepoint",
            )

            def create_user(role="analyst"):
                user_id = str(uuid4())

                user = User(
                    id=user_id,
                    email=f"{user_id}@example.invalid",
                    password_hash="integration-test-only",
                    role=role,
                    is_active=True,
                )

                session.add(user)
                session.flush()

                return user

            def create_document(directory, text):
                folder = tmp_path / directory
                folder.mkdir()

                path = folder / "report.xlsx"

                pd.DataFrame({
                    "Description": [text],
                    "Revenue": [100000],
                }).to_excel(
                    path,
                    index=False,
                )

                return path

            try:
                owner = create_user()
                other_user = create_user()
                assigned_user = create_user()
                admin = create_user(role="admin")

                path_a = create_document(
                    "owner",
                    "ALPHA_SALES_EVIDENCE",
                )

                path_b = create_document(
                    "other",
                    "BETA_CONFIDENTIAL_EVIDENCE",
                )

                first = ingest_document(
                    session,
                    owner,
                    str(path_a),
                    "report.xlsx",
                    target_collection=collection,
                )

                second = ingest_document(
                    session,
                    other_user,
                    str(path_b),
                    "report.xlsx",
                    target_collection=collection,
                )

                yield {
                    "session": session,
                    "collection": collection,
                    "owner": owner,
                    "other_user": other_user,
                    "assigned_user": assigned_user,
                    "admin": admin,
                    "first": first,
                    "second": second,
                }

            finally:
                session.close()

                if transaction.is_active:
                    transaction.rollback()

    finally:
        client.delete_collection(collection_name)


def permissions(context, user):
    return get_authorized_resource_identifiers(
        context["session"],
        context[user],
        ResourceType.DOCUMENT,
    )


def test_ingestion_registers_actual_resource(
    ingestion_environment,
):
    context = ingestion_environment
    result = context["first"]

    resource = context["session"].get(
        Resource,
        result["resource_id"],
    )

    assert resource is not None
    assert resource.owner_id == context["owner"].id
    assert resource.resource_type == ResourceType.DOCUMENT.value
    assert result["chunk_count"] > 0


def test_actual_index_contains_resource_metadata(
    ingestion_environment,
):
    context = ingestion_environment

    resource_id = context["first"]["resource_id"]

    records = context["collection"].get(
        where={
            "resource_id": resource_id
        },
        include=["documents", "metadatas"],
    )

    assert records["ids"]

    assert any(
        "ALPHA_SALES_EVIDENCE" in text
        for text in records["documents"]
    )

    for metadata in records["metadatas"]:
        assert metadata["resource_id"] == resource_id
        assert metadata["source"] == "report.xlsx"


def test_same_filename_documents_are_isolated(
    ingestion_environment,
):
    context = ingestion_environment

    first_id = context["first"]["resource_id"]
    second_id = context["second"]["resource_id"]

    assert first_id != second_id

    assert permissions(
        context,
        "owner",
    ) == frozenset({first_id})

    assert permissions(
        context,
        "other_user",
    ) == frozenset({second_id})


def test_owner_cannot_retrieve_other_users_document(
    ingestion_environment,
):
    context = ingestion_environment

    allowed = permissions(
        context,
        "owner",
    )

    results = retrieve_authorized_chunks(
        "BETA_CONFIDENTIAL_EVIDENCE",
        allowed,
        top_k=4,
        target_collection=context["collection"],
    )

    assert results

    assert all(
        "BETA_CONFIDENTIAL_EVIDENCE" not in text
        for text in results
    )

    assert any(
        "ALPHA_SALES_EVIDENCE" in text
        for text in results
    )


def test_actual_hybrid_retrieval_preserves_isolation(
    ingestion_environment,
):
    context = ingestion_environment

    results = retrieve_authorized_hybrid_chunks(
        "BETA_CONFIDENTIAL_EVIDENCE",
        permissions(context, "owner"),
        top_k=4,
        candidate_k=10,
        target_collection=context["collection"],
    )

    assert results

    assert all(
        "BETA_CONFIDENTIAL_EVIDENCE" not in chunk.text
        for chunk in results
    )

    assert all(
        chunk.chunk_id.startswith(
            context["first"]["resource_id"] + ":"
        )
        for chunk in results
    )


def test_unassigned_user_cannot_retrieve_documents(
    ingestion_environment,
):
    context = ingestion_environment

    allowed = permissions(
        context,
        "assigned_user",
    )

    assert allowed == frozenset()

    result = retrieve_authorized_chunks(
        "Show sales report",
        allowed,
        target_collection=context["collection"],
    )

    assert result == []


def test_admin_has_no_automatic_document_access(
    ingestion_environment,
):
    context = ingestion_environment

    assert permissions(
        context,
        "admin",
    ) == frozenset()


def test_document_grant_enables_actual_retrieval(
    ingestion_environment,
):
    context = ingestion_environment
    session = context["session"]

    resource_id = context["first"]["resource_id"]

    grant = ResourceGrant(
        resource_id=resource_id,
        user_id=context["assigned_user"].id,
    )

    session.add(grant)
    session.flush()

    allowed = permissions(
        context,
        "assigned_user",
    )

    assert allowed == frozenset({resource_id})

    authorized = AuthorizedCollection(
        context["collection"],
        allowed,
    )

    records = authorized.get()

    assert records["documents"]

    assert all(
        metadata["resource_id"] == resource_id
        for metadata in records["metadatas"]
    )


def test_revocation_blocks_subsequent_retrieval(
    ingestion_environment,
):
    context = ingestion_environment
    session = context["session"]

    resource_id = context["first"]["resource_id"]

    grant = ResourceGrant(
        resource_id=resource_id,
        user_id=context["assigned_user"].id,
    )

    session.add(grant)
    session.flush()

    assert resource_id in permissions(
        context,
        "assigned_user",
    )

    session.delete(grant)
    session.flush()

    allowed = permissions(
        context,
        "assigned_user",
    )

    assert allowed == frozenset()

    result = retrieve_authorized_hybrid_chunks(
        "Show sales evidence",
        allowed,
        target_collection=context["collection"],
    )

    assert result == []
