
from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Response,
)

from sqlalchemy.orm import Session

from app.api.document_schemas import (
    DocumentDeleteResponse,
    DocumentListResponse,
    DocumentMetadata,
)

from app.auth.auth_db import get_auth_session

from app.auth.dependencies import get_current_user

from app.auth.models import User

from app.auth.resource_service import (
    ResourceAccessDenied,
    ResourceNotFound,
)

from app.services.document_library import (
    get_document_metadata,
    list_documents,
)

from app.services.document_lifecycle import (
    delete_document,
)

from app.utils.logger import get_logger


logger = get_logger(__name__)


router = APIRouter(
    prefix="/api/v1/documents",
    tags=["Documents"],
)


CurrentUser = Annotated[
    User,
    Depends(get_current_user),
]

AuthSession = Annotated[
    Session,
    Depends(get_auth_session),
]


def document_http_error(
    exc: Exception,
) -> HTTPException:

    headers = {
        "Cache-Control": "no-store, private",
    }

    if isinstance(
        exc,
        ResourceNotFound,
    ):

        return HTTPException(
            status_code=404,
            detail="Document not found.",
            headers=headers,
        )

    if isinstance(
        exc,
        ResourceAccessDenied,
    ):

        return HTTPException(
            status_code=403,
            detail="Document operation is not permitted.",
            headers=headers,
        )

    logger.error(
        "Document operation failed: error_type=%s",
        type(exc).__name__,
    )

    return HTTPException(
        status_code=500,
        detail="Unable to complete the document operation.",
        headers=headers,
    )


@router.get(
    "",
    response_model=DocumentListResponse,
)
def get_documents(

    current_user: CurrentUser,

    session: AuthSession,

    response: Response,

    limit: Annotated[
        int,
        Query(ge=1, le=50),
    ] = 20,

    offset: Annotated[
        int,
        Query(ge=0, le=10_000),
    ] = 0,

) -> DocumentListResponse:

    try:

        result = list_documents(
            session,
            current_user,
            limit=limit,
            offset=offset,
        )

        response.headers[
            "Cache-Control"
        ] = "no-store, private"

        return result

    except Exception as exc:

        raise document_http_error(
            exc
        ) from exc


@router.get(
    "/{resource_id}",
    response_model=DocumentMetadata,
)
def get_document(

    resource_id: str,

    current_user: CurrentUser,

    session: AuthSession,

    response: Response,

) -> DocumentMetadata:

    try:

        result = get_document_metadata(
            session,
            current_user,
            resource_id,
        )

        response.headers[
            "Cache-Control"
        ] = "no-store, private"

        return result

    except Exception as exc:

        raise document_http_error(
            exc
        ) from exc


@router.delete(
    "/{resource_id}",
    response_model=DocumentDeleteResponse,
    responses={
        202: {
            "model": DocumentDeleteResponse,
            "description": (
                "Access revoked; storage cleanup pending."
            ),
        },
    },
)
def remove_document(

    resource_id: str,

    current_user: CurrentUser,

    session: AuthSession,

    response: Response,

) -> DocumentDeleteResponse:

    try:

        result = delete_document(
            session,
            current_user,
            resource_id,
        )

        response.headers[
            "Cache-Control"
        ] = "no-store, private"

        if result.status == "cleanup_pending":

            response.status_code = 202

        return result

    except Exception as exc:

        raise document_http_error(
            exc
        ) from exc
