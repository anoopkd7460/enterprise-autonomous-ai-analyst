"""Secure document ingestion and resource registration."""

from pathlib import Path
from uuid import uuid4

from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.permissions import (
    Permission,
    has_permission,
)
from app.auth.resource_models import (
    Resource,
    ResourceType,
)
from app.auth.resource_service import ResourceAccessDenied
from app.rag.chunking import chunk_text
from app.rag.loaders import load_document
from app.rag.vector_store import (
    add_resource_chunks,
    collection,
)
from app.utils.logger import get_logger


logger = get_logger(__name__)

SUPPORTED_DOCUMENT_EXTENSIONS = frozenset({
    ".pdf",
    ".xlsx",
    ".xls",
})

MAX_DOCUMENT_BYTES = 10 * 1024 * 1024
MAX_DOCUMENT_CHARACTERS = 1_000_000
MAX_DOCUMENT_CHUNKS = 1000


class DocumentValidationError(ValueError):
    """The uploaded document could not be accepted."""


class DocumentIngestionError(RuntimeError):
    """Document indexing or registration failed."""


def validate_document_filename(filename: str) -> str:
    """Validate a document name without using it as a storage path."""

    if not isinstance(filename, str):
        raise DocumentValidationError(
            "Invalid document filename"
        )

    filename = filename.replace("\\", "/").split("/")[-1].strip()

    if not filename or len(filename) > 255:
        raise DocumentValidationError(
            "Invalid document filename"
        )

    if any(ord(character) < 32 for character in filename):
        raise DocumentValidationError(
            "Invalid document filename"
        )

    extension = Path(filename).suffix.lower()

    if extension not in SUPPORTED_DOCUMENT_EXTENSIONS:
        raise DocumentValidationError(
            "Unsupported document format"
        )

    return filename


def ingest_document(
    session: Session,
    owner: User,
    path: str,
    filename: str,
    *,
    target_collection=None,
) -> dict:
    """Register and index a document for its authenticated owner."""

    if (
        not owner.id
        or not owner.is_active
        or not has_permission(
            owner,
            Permission.RUN_ANALYSIS,
        )
    ):
        raise ResourceAccessDenied(
            "Document ingestion is not permitted"
        )

    filename = validate_document_filename(filename)

    document_path = Path(path)

    if not document_path.is_file():
        raise DocumentValidationError(
            "Document file is unavailable"
        )

    if (
        document_path.suffix.lower()
        != Path(filename).suffix.lower()
    ):
        raise DocumentValidationError(
            "Document format mismatch"
        )

    size = document_path.stat().st_size

    if size == 0:
        raise DocumentValidationError(
            "Document is empty"
        )

    if size > MAX_DOCUMENT_BYTES:
        raise DocumentValidationError(
            "Document exceeds the permitted size"
        )

    try:
        text = load_document(str(document_path))

    except Exception as exc:
        raise DocumentValidationError(
            "Document could not be parsed"
        ) from exc

    if not isinstance(text, str) or not text.strip():
        raise DocumentValidationError(
            "Document contains no extractable text"
        )

    if len(text) > MAX_DOCUMENT_CHARACTERS:
        raise DocumentValidationError(
            "Document contains too much text"
        )

    chunks = chunk_text(text)

    chunks = [
        chunk
        for chunk in chunks
        if isinstance(chunk, str) and chunk.strip()
    ]

    if not chunks:
        raise DocumentValidationError(
            "Document contains no indexable content"
        )

    if len(chunks) > MAX_DOCUMENT_CHUNKS:
        raise DocumentValidationError(
            "Document exceeds the permitted chunk limit"
        )

    resource_id = str(uuid4())

    target = (
        collection
        if target_collection is None
        else target_collection
    )

    indexing_started = False

    try:
        resource = Resource(
            id=resource_id,
            owner_id=owner.id,
            resource_type=ResourceType.DOCUMENT.value,
            resource_key=resource_id,
        )

        session.add(resource)
        session.flush()

        indexing_started = True

        indexed_count = add_resource_chunks(
            resource_id,
            filename,
            chunks,
            target_collection=target,
        )

        if indexed_count != len(chunks):
            raise DocumentIngestionError(
                "Document indexing was incomplete"
            )

        session.commit()

    except Exception as exc:

        # Compensate for possible partial vector-store writes.
        try:
            if indexing_started:
                target.delete(
                    where={
                        "resource_id": resource_id
                    }
                )

        except Exception:
            logger.error(
                "Document cleanup failed for resource_id=%s",
                resource_id,
            )

        finally:
            session.rollback()

        logger.error(
            "Document ingestion failed: resource_id=%s error_type=%s",
            resource_id,
            type(exc).__name__,
        )

        raise DocumentIngestionError(
            "Unable to index the document"
        ) from exc

    return {
        "resource_id": resource_id,
        "filename": filename,
        "chunk_count": indexed_count,
        "status": "indexed",
    }