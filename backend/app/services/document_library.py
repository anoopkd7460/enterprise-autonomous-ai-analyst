
from uuid import UUID

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.document_schemas import (
    DocumentListResponse,
    DocumentMetadata,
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

from app.services.document_service import (
    validate_document_filename,
)

from app.utils.logger import get_logger


logger = get_logger(__name__)

MAX_DOCUMENT_PAGE_SIZE = 50
MAX_DOCUMENT_OFFSET = 10_000


def validate_resource_id(
    resource_id: str,
) -> str:

    try:
        canonical = str(UUID(resource_id))

    except (ValueError, TypeError, AttributeError):
        raise ResourceNotFound(
            "Document not found."
        ) from None

    if canonical != resource_id:
        raise ResourceNotFound(
            "Document not found."
        )

    return canonical


def require_document_reader(
    user: User,
) -> None:

    if (
        not user.id
        or not user.is_active
        or not has_permission(
            user,
            Permission.VIEW_RESULTS,
        )
    ):
        raise ResourceAccessDenied(
            "Document access is not permitted."
        )


def authorized_document_query(
    user: User,
):

    require_document_reader(user)

    grant_exists = (
        select(ResourceGrant.id)
        .where(
            ResourceGrant.resource_id
            == Resource.id,

            ResourceGrant.user_id
            == user.id,
        )
        .exists()
    )

    return select(Resource).where(

        Resource.resource_type
        == ResourceType.DOCUMENT.value,

        or_(
            Resource.owner_id == user.id,
            grant_exists,
        ),
    )


def can_delete_document(
    user: User,
    resource: Resource,
) -> bool:

    if not user.is_active:
        return False

    if (
        resource.resource_type
        != ResourceType.DOCUMENT.value
    ):
        return False

    return (
        has_permission(
            user,
            Permission.MANAGE_RESOURCES,
        )
        or (
            resource.owner_id == user.id
            and has_permission(
                user,
                Permission.RUN_ANALYSIS,
            )
        )
    )


def read_document_filename(
    resource_id: str,
    *,
    target_collection=None,
) -> str | None:

    validate_resource_id(resource_id)

    target = (
        collection
        if target_collection is None
        else target_collection
    )

    try:

        result = target.get(
            where={
                "resource_id": resource_id,
            },

            limit=1,

            include=["metadatas"],
        )

        ids = result.get("ids")
        metadatas = result.get("metadatas")

        if (
            not isinstance(ids, list)
            or not isinstance(metadatas, list)
            or len(ids) != 1
            or len(metadatas) != 1
        ):
            return None

        metadata = metadatas[0]

        if not isinstance(metadata, dict):
            return None

        if metadata.get("resource_id") != resource_id:
            return None

        chunk_id = ids[0]

        if (
            not isinstance(chunk_id, str)
            or not chunk_id.startswith(
                resource_id + ":"
            )
        ):
            return None

        filename = validate_document_filename(
            metadata.get("source")
        )

        return filename

    except Exception as exc:

        logger.warning(
            "Document metadata unavailable: resource_id=%s error_type=%s",
            resource_id,
            type(exc).__name__,
        )

        return None


def build_document_metadata(
    user: User,
    resource: Resource,
    *,
    target_collection=None,
) -> DocumentMetadata:

    filename = read_document_filename(
        resource.id,
        target_collection=target_collection,
    )

    return DocumentMetadata(

        resource_id=resource.id,

        filename=filename,

        status=(
            "available"
            if filename is not None
            else "unavailable"
        ),

        access=(
            "owner"
            if resource.owner_id == user.id
            else "granted"
        ),

        can_delete=can_delete_document(
            user,
            resource,
        ),
    )


def list_documents(
    session: Session,
    user: User,
    *,
    limit: int = 20,
    offset: int = 0,
    target_collection=None,
) -> DocumentListResponse:

    if (
        type(limit) is not int
        or limit < 1
        or limit > MAX_DOCUMENT_PAGE_SIZE
    ):
        raise ValueError(
            "Invalid document page size."
        )

    if (
        type(offset) is not int
        or offset < 0
        or offset > MAX_DOCUMENT_OFFSET
    ):
        raise ValueError(
            "Invalid document page offset."
        )

    statement = (
        authorized_document_query(user)
        .order_by(Resource.id)
        .offset(offset)
        .limit(limit + 1)
    )

    resources = session.scalars(
        statement
    ).all()

    has_more = len(resources) > limit

    documents = [

        build_document_metadata(
            user,
            resource,
            target_collection=target_collection,
        )

        for resource in resources[:limit]

    ]

    return DocumentListResponse(
        documents=documents,
        limit=limit,
        offset=offset,
        has_more=has_more,
    )


def get_document_metadata(
    session: Session,
    user: User,
    resource_id: str,
    *,
    target_collection=None,
) -> DocumentMetadata:

    resource_id = validate_resource_id(
        resource_id
    )

    statement = (
        authorized_document_query(user)
        .where(
            Resource.id == resource_id
        )
    )

    resource = session.scalar(
        statement
    )

    if resource is None:
        raise ResourceNotFound(
            "Document not found."
        )

    return build_document_metadata(
        user,
        resource,
        target_collection=target_collection,
    )
