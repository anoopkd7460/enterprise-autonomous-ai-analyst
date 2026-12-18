"""Tests for authenticated document upload."""

from pathlib import Path
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.api import routes
from app.api.main import app
from app.auth.auth_db import get_auth_session
from app.services.document_service import (
    DocumentIngestionError,
    DocumentValidationError,
)


@pytest.fixture
def upload_context(
    authenticated_client,
    monkeypatch,
):
    session = MagicMock()

    monkeypatch.setitem(
        app.dependency_overrides,
        get_auth_session,
        lambda: session,
    )

    ingestion = MagicMock(
        return_value={
            "resource_id": str(uuid4()),
            "filename": "report.pdf",
            "chunk_count": 2,
            "status": "indexed",
        }
    )

    monkeypatch.setattr(
        routes,
        "ingest_document",
        ingestion,
    )

    return authenticated_client, session, ingestion


def upload(client, filename="report.pdf", content=b"PDF"):
    return client.post(
        "/api/v1/documents",
        files={
            "file": (
                filename,
                content,
                "application/pdf",
            )
        },
    )


def test_authenticated_document_upload(
    upload_context,
):
    client, session, ingestion = upload_context

    response = upload(client)

    assert response.status_code == 201
    assert response.json()["status"] == "indexed"

    arguments = ingestion.call_args.args

    assert arguments[0] is session

    assert arguments[1].email == (
        "analyst@example.invalid"
    )

    assert arguments[3] == "report.pdf"

    assert not Path(arguments[2]).exists()


def test_upload_requires_authentication():
    with TestClient(app) as client:
        response = upload(client)

    assert response.status_code == 401


def test_unsupported_document_format(
    upload_context,
):
    client, _, ingestion = upload_context

    response = upload(
        client,
        filename="malware.exe",
    )

    assert response.status_code == 400

    ingestion.assert_not_called()


def test_oversized_document_is_rejected(
    upload_context,
    monkeypatch,
):
    client, _, ingestion = upload_context

    monkeypatch.setattr(
        routes,
        "MAX_DOCUMENT_BYTES",
        2,
    )

    response = upload(
        client,
        content=b"oversized",
    )

    assert response.status_code == 413

    ingestion.assert_not_called()


def test_ingestion_failure_returns_generic_error(
    upload_context,
):
    client, _, ingestion = upload_context

    ingestion.side_effect = DocumentIngestionError(
        "Private infrastructure details"
    )

    response = upload(client)

    assert response.status_code == 503

    assert "Private infrastructure" not in response.text

    temporary_path = ingestion.call_args.args[2]

    assert not Path(temporary_path).exists()


def test_invalid_document_returns_bad_request(
    upload_context,
):
    client, _, ingestion = upload_context

    ingestion.side_effect = DocumentValidationError(
        "Document could not be parsed"
    )

    response = upload(client)

    assert response.status_code == 400


def test_missing_document_is_rejected(
    upload_context,
):
    client, _, ingestion = upload_context

    response = client.post(
        "/api/v1/documents"
    )

    assert response.status_code == 422

    ingestion.assert_not_called()
