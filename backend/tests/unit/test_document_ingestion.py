"""Tests for secure document ingestion."""

from types import SimpleNamespace
from unittest.mock import MagicMock
from uuid import UUID, uuid4

import pytest

from app.auth.resource_service import ResourceAccessDenied
from app.auth.resource_models import ResourceType
from app.services import document_service as service


@pytest.fixture
def owner():
    return SimpleNamespace(
        id=str(uuid4()),
        is_active=True,
        role="analyst",
    )


@pytest.fixture
def document(tmp_path):
    path = tmp_path / "report.pdf"
    path.write_bytes(b"synthetic document")
    return path


@pytest.fixture
def ingestion_context(monkeypatch):
    session = MagicMock()
    target = MagicMock()

    loader = MagicMock(
        return_value="Sales revenue report"
    )

    chunker = MagicMock(
        return_value=[
            "Sales revenue",
            "Sales growth",
        ]
    )

    indexer = MagicMock(
        return_value=2
    )

    monkeypatch.setattr(
        service,
        "load_document",
        loader,
    )

    monkeypatch.setattr(
        service,
        "chunk_text",
        chunker,
    )

    monkeypatch.setattr(
        service,
        "add_resource_chunks",
        indexer,
    )

    return session, target, loader, indexer


def test_document_registration_preserves_owner(
    owner,
    document,
    ingestion_context,
):
    session, target, _, indexer = ingestion_context

    result = service.ingest_document(
        session,
        owner,
        str(document),
        "report.pdf",
        target_collection=target,
    )

    resource = session.add.call_args.args[0]

    assert resource.owner_id == owner.id
    assert resource.resource_type == ResourceType.DOCUMENT.value

    assert resource.id == result["resource_id"]

    assert str(UUID(resource.id)) == resource.id

    assert result["chunk_count"] == 2
    assert result["status"] == "indexed"

    assert indexer.call_args.args[0] == resource.id

    session.flush.assert_called_once()
    session.commit.assert_called_once()
    session.rollback.assert_not_called()


def test_indexing_occurs_before_commit(
    owner,
    document,
    ingestion_context,
):
    session, target, _, indexer = ingestion_context

    def verify_indexing(*args, **kwargs):
        session.flush.assert_called_once()
        session.commit.assert_not_called()
        return 2

    indexer.side_effect = verify_indexing

    service.ingest_document(
        session,
        owner,
        str(document),
        "report.pdf",
        target_collection=target,
    )

    session.commit.assert_called_once()


def test_indexing_failure_rolls_back_resource(
    owner,
    document,
    ingestion_context,
):
    session, target, _, indexer = ingestion_context

    indexer.side_effect = RuntimeError(
        "Indexing failed"
    )

    with pytest.raises(
        service.DocumentIngestionError
    ):
        service.ingest_document(
            session,
            owner,
            str(document),
            "report.pdf",
            target_collection=target,
        )

    resource = session.add.call_args.args[0]

    target.delete.assert_called_once_with(
        where={
            "resource_id": resource.id
        }
    )

    session.rollback.assert_called_once()
    session.commit.assert_not_called()


def test_commit_failure_cleans_indexed_chunks(
    owner,
    document,
    ingestion_context,
):
    session, target, _, _ = ingestion_context

    session.commit.side_effect = RuntimeError(
        "Commit failed"
    )

    with pytest.raises(
        service.DocumentIngestionError
    ):
        service.ingest_document(
            session,
            owner,
            str(document),
            "report.pdf",
            target_collection=target,
        )

    resource = session.add.call_args.args[0]

    target.delete.assert_called_once_with(
        where={
            "resource_id": resource.id
        }
    )

    session.rollback.assert_called_once()


def test_cleanup_failure_still_rolls_back(
    owner,
    document,
    ingestion_context,
):
    session, target, _, indexer = ingestion_context

    indexer.side_effect = RuntimeError(
        "Indexing failed"
    )

    target.delete.side_effect = RuntimeError(
        "Cleanup failed"
    )

    with pytest.raises(
        service.DocumentIngestionError
    ):
        service.ingest_document(
            session,
            owner,
            str(document),
            "report.pdf",
            target_collection=target,
        )

    session.rollback.assert_called_once()


def test_same_filename_creates_unique_resources(
    owner,
    document,
    ingestion_context,
):
    session, target, _, _ = ingestion_context

    first = service.ingest_document(
        session,
        owner,
        str(document),
        "report.pdf",
        target_collection=target,
    )

    second = service.ingest_document(
        session,
        owner,
        str(document),
        "report.pdf",
        target_collection=target,
    )

    assert first["resource_id"] != second["resource_id"]


@pytest.mark.parametrize(
    "role,active",
    [
        ("viewer", True),
        ("analyst", False),
    ],
)
def test_unauthorized_users_cannot_ingest(
    owner,
    document,
    ingestion_context,
    role,
    active,
):
    session, target, loader, indexer = ingestion_context

    owner.role = role
    owner.is_active = active

    with pytest.raises(ResourceAccessDenied):
        service.ingest_document(
            session,
            owner,
            str(document),
            "report.pdf",
            target_collection=target,
        )

    loader.assert_not_called()
    indexer.assert_not_called()
    session.add.assert_not_called()


@pytest.mark.parametrize(
    "filename",
    [
        "",
        "malware.exe",
        "script.py",
        "report.pdf.exe",
        "invalid\nreport.pdf",
    ],
)
def test_invalid_filenames_are_rejected(
    filename,
):
    with pytest.raises(
        service.DocumentValidationError
    ):
        service.validate_document_filename(
            filename
        )


def test_filename_cannot_control_storage_path():
    assert service.validate_document_filename(
        "../../report.pdf"
    ) == "report.pdf"

    assert service.validate_document_filename(
        r"C:\private\report.pdf"
    ) == "report.pdf"


def test_document_without_text_is_rejected(
    owner,
    document,
    ingestion_context,
):
    session, target, loader, indexer = ingestion_context

    loader.return_value = "   "

    with pytest.raises(
        service.DocumentValidationError
    ):
        service.ingest_document(
            session,
            owner,
            str(document),
            "report.pdf",
            target_collection=target,
        )

    session.add.assert_not_called()
    indexer.assert_not_called()


def test_invalid_document_content_is_rejected(
    owner,
    document,
    ingestion_context,
):
    session, target, loader, indexer = ingestion_context

    loader.side_effect = ValueError(
        "Invalid PDF content"
    )

    with pytest.raises(
        service.DocumentValidationError
    ):
        service.ingest_document(
            session,
            owner,
            str(document),
            "report.pdf",
            target_collection=target,
        )

    session.add.assert_not_called()
    indexer.assert_not_called()


def test_document_size_limit(
    owner,
    document,
    ingestion_context,
    monkeypatch,
):
    session, target, loader, indexer = ingestion_context

    monkeypatch.setattr(
        service,
        "MAX_DOCUMENT_BYTES",
        1,
    )

    with pytest.raises(
        service.DocumentValidationError
    ):
        service.ingest_document(
            session,
            owner,
            str(document),
            "report.pdf",
            target_collection=target,
        )

    loader.assert_not_called()
    indexer.assert_not_called()


def test_incomplete_indexing_is_rolled_back(
    owner,
    document,
    ingestion_context,
):
    session, target, _, indexer = ingestion_context

    indexer.return_value = 1

    with pytest.raises(
        service.DocumentIngestionError
    ):
        service.ingest_document(
            session,
            owner,
            str(document),
            "report.pdf",
            target_collection=target,
        )

    target.delete.assert_called_once()
    session.rollback.assert_called_once()
    session.commit.assert_not_called()
