
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.document_schemas import (
    DocumentDeleteResponse,
)

from app.auth.document_models import (
    DocumentCleanupJob,
)

from app.auth.models import User

from app.auth.permissions import (
    Permission,
    has_permission,
)

from app.auth.resource_models import (
    Resource,
    ResourceGrant,
    ResourceType,
)

from app.auth.resource_service import (
    ResourceAccessDenied,
    ResourceNotFound,
)

from app.rag.vector_store import collection

from app.services.document_library import (
    can_delete_document,
    validate_resource_id,
)

from app.utils.logger import get_logger


logger = get_logger(__name__)


def complete_document_cleanup(
    session: Session,
    resource_id: str,
    *,
    target_collection=None,
) -> bool:

    validate_resource_id(resource_id)

    target = (
        collection
        if target_collection is None
        else target_collection
    )

    try:

        job = session.scalar(
            select(DocumentCleanupJob)
            .where(
                DocumentCleanupJob.resource_id
                == resource_id
            )
            .with_for_update()
        )

        if job is None:
            session.rollback()
            return True

        if session.get(
            Resource,
            resource_id,
        ) is not None:

            raise RuntimeError(
                "Cleanup cannot run for an active resource."
            )

        target.delete(
            where={
                "resource_id": resource_id,
            }
        )

        remaining = target.get(
            where={
                "resource_id": resource_id,
            },
            limit=1,
            include=["metadatas"],
        )

        if remaining.get("ids") != []:
            raise RuntimeError(
                "Document cleanup could not be verified."
            )

        session.delete(job)

        session.commit()

        return True

    except Exception as exc:

        session.rollback()

        logger.warning(
            "Document cleanup pending: resource_id=%s error_type=%s",
            resource_id,
            type(exc).__name__,
        )

        return False


def delete_document(
    session: Session,
    user: User,
    resource_id: str,
    *,
    target_collection=None,
) -> DocumentDeleteResponse:

    if (
        not user.id
        or not user.is_active
        or not (
            has_permission(
                user,
                Permission.RUN_ANALYSIS,
            )
            or has_permission(
                user,
                Permission.MANAGE_RESOURCES,
            )
        )
    ):
        raise ResourceAccessDenied(
            "Document deletion is not permitted."
        )

    resource_id = validate_resource_id(
        resource_id
    )

    try:

        resource = session.scalar(

            select(Resource)

            .where(

                Resource.id == resource_id,

                Resource.resource_type
                == ResourceType.DOCUMENT.value,

            )

            .with_for_update()

        )

        if (
            resource is None
            or not can_delete_document(
                user,
                resource,
            )
        ):
            raise ResourceNotFound(
                "Document not found."
            )

        session.add(
            DocumentCleanupJob(
                resource_id=resource_id,
            )
        )

        session.execute(
            delete(ResourceGrant)
            .where(
                ResourceGrant.resource_id
                == resource_id
            )
        )

        session.delete(resource)

        session.commit()

    except Exception:

        session.rollback()

        raise

    cleaned = complete_document_cleanup(
        session,
        resource_id,
        target_collection=target_collection,
    )

    return DocumentDeleteResponse(

        resource_id=resource_id,

        status=(
            "deleted"
            if cleaned
            else "cleanup_pending"
        ),
    )


def retry_pending_document_cleanup(
    session: Session,
    *,
    limit: int = 50,
    target_collection=None,
) -> dict:

    if (
        type(limit) is not int
        or limit < 1
        or limit > 100
    ):
        raise ValueError(
            "Invalid cleanup batch size."
        )

    resource_ids = session.scalars(
        select(
            DocumentCleanupJob.resource_id
        )
        .order_by(
            DocumentCleanupJob.created_at,
            DocumentCleanupJob.resource_id,
        )
        .limit(limit)
    ).all()

    session.rollback()

    completed = 0

    pending = 0

    for resource_id in resource_ids:

        success = complete_document_cleanup(
            session,
            resource_id,
            target_collection=target_collection,
        )

        if success:
            completed += 1
        else:
            pending += 1

    return {
        "processed": len(resource_ids),
        "completed": completed,
        "pending": pending,
    }
