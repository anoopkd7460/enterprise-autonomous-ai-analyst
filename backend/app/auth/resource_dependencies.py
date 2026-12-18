"""FastAPI dependencies for protected business resources."""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.auth.auth_db import get_auth_session
from app.auth.dependencies import get_current_user
from app.auth.models import User
from app.auth.resource_models import ResourceType
from app.auth.resource_service import (
    get_authorized_resource_identifiers,
)


def get_allowed_document_ids(
    current_user: Annotated[
        User,
        Depends(get_current_user),
    ],
    session: Annotated[
        Session,
        Depends(get_auth_session),
    ],
) -> frozenset[str]:
    """Resolve document permissions for the current request."""

    return get_authorized_resource_identifiers(
        session,
        current_user,
        ResourceType.DOCUMENT,
    )


def get_allowed_dataset_ids(
    current_user: Annotated[
        User,
        Depends(get_current_user),
    ],
    session: Annotated[
        Session,
        Depends(get_auth_session),
    ],
) -> frozenset[str]:
    """Resolve dataset permissions for the current request."""

    return get_authorized_resource_identifiers(
        session,
        current_user,
        ResourceType.DATASET,
    )