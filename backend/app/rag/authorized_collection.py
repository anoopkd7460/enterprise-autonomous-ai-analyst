"""Authorization-aware access to document collections."""

from collections.abc import Collection
from typing import Any
from uuid import UUID

from app.auth.resource_service import ResourceAccessDenied


def normalize_document_ids(
    resource_ids: Collection[str] | None,
) -> frozenset[str]:
    """Validate trusted document resource identifiers."""

    if resource_ids is None:
        raise ResourceAccessDenied(
            "Document authorization context is required"
        )

    if isinstance(resource_ids, (str, bytes)):
        raise ResourceAccessDenied(
            "Invalid document authorization context"
        )

    normalized = set()

    for resource_id in resource_ids:
        if not isinstance(resource_id, str):
            raise ResourceAccessDenied(
                "Invalid document resource identifier"
            )

        try:
            canonical = str(UUID(resource_id))
        except (ValueError, TypeError) as exc:
            raise ResourceAccessDenied(
                "Invalid document resource identifier"
            ) from exc

        if canonical != resource_id:
            raise ResourceAccessDenied(
                "Invalid document resource identifier"
            )

        normalized.add(canonical)

    return frozenset(normalized)


class AuthorizedCollection:
    """Restrict document retrieval to authorized resource IDs."""

    def __init__(
        self,
        collection: Any,
        allowed_document_ids: Collection[str] | None,
    ) -> None:

        self._collection = collection

        self._allowed_document_ids = normalize_document_ids(
            allowed_document_ids
        )

        if not self._allowed_document_ids:
            raise ResourceAccessDenied(
                "No authorized documents"
            )

    def _authorization_filter(self) -> dict:
        """Build the mandatory ChromaDB metadata filter."""

        return {
            "resource_id": {
                "$in": sorted(
                    self._allowed_document_ids
                )
            }
        }

    def _validate_metadata(self, metadata: Any) -> None:
        """Reject records outside the authorized scope."""

        if not isinstance(metadata, dict):
            raise ResourceAccessDenied(
                "Invalid document metadata"
            )

        resource_id = metadata.get("resource_id")

        if (
            not isinstance(resource_id, str)
            or resource_id not in self._allowed_document_ids
        ):
            raise ResourceAccessDenied(
                "Unauthorized document returned"
            )

    def get(self, **kwargs) -> dict:
        """Load only authorized document records."""

        if "where" in kwargs:
            raise ResourceAccessDenied(
                "Overriding document authorization is prohibited"
            )

        include = list(
            kwargs.pop("include", None)
            or ["documents", "metadatas"]
        )

        if "metadatas" not in include:
            include.append("metadatas")

        result = self._collection.get(
            where=self._authorization_filter(),
            include=include,
            **kwargs,
        )

        ids = result.get("ids")
        metadatas = result.get("metadatas")

        if (
            ids is None
            or metadatas is None
            or len(ids) != len(metadatas)
        ):
            raise ResourceAccessDenied(
                "Invalid document retrieval result"
            )

        for metadata in metadatas:
            self._validate_metadata(metadata)

        return result

    def query(self, **kwargs) -> dict:
        """Perform dense retrieval within authorized documents."""

        if "where" in kwargs:
            raise ResourceAccessDenied(
                "Overriding document authorization is prohibited"
            )

        include = list(
            kwargs.pop("include", None)
            or ["documents", "metadatas", "distances"]
        )

        if "metadatas" not in include:
            include.append("metadatas")

        result = self._collection.query(
            where=self._authorization_filter(),
            include=include,
            **kwargs,
        )

        ids = result.get("ids")
        metadatas = result.get("metadatas")

        if (
            ids is None
            or metadatas is None
            or len(ids) != len(metadatas)
        ):
            raise ResourceAccessDenied(
                "Invalid document retrieval result"
            )

        for id_group, metadata_group in zip(
            ids,
            metadatas,
        ):
            if (
                metadata_group is None
                or len(id_group) != len(metadata_group)
            ):
                raise ResourceAccessDenied(
                    "Invalid document retrieval result"
                )

            for metadata in metadata_group:
                self._validate_metadata(metadata)

        return result