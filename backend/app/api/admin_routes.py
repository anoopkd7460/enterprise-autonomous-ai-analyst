"""Permission-protected administration endpoints."""

from typing import Annotated
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Response,
)

from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute

from sqlalchemy.orm import Session

from app.api.admin_schemas import (
    CreateUserRequest,
    GrantListResponse,
    ManagedGrant,
    ManagedUser,
    ResourceListResponse,
    RevokeGrantResponse,
    UpdateUserRequest,
    UserListResponse,
)

from app.auth.auth_db import get_auth_session
from app.auth.models import User

from app.auth.permissions import (
    Permission,
    require_permission,
)

from app.auth.resource_service import (
    ResourceAccessDenied,
    ResourceNotFound,
    grant_resource_access,
    revoke_resource_access,
)

from app.auth.user_service import create_user

from app.services.admin_service import (
    AdminConflict,
    AdminUserNotFound,
    build_grant_response,
    list_resource_grants,
    list_resources,
    list_users,
    require_admin_permission,
    update_user,
)


class AdminRoute(APIRoute):

    def get_route_handler(self):

        original = super().get_route_handler()

        async def handler(request):

            try:
                response = await original(request)

            except RequestValidationError:

                return JSONResponse(
                    status_code=422,
                    content={
                        "detail": "Invalid administration request."
                    },
                    headers={
                        "Cache-Control": "no-store, private",
                    },
                )

            except HTTPException as exc:

                raise HTTPException(
                    status_code=exc.status_code,
                    detail=exc.detail,
                    headers={
                        **(exc.headers or {}),
                        "Cache-Control": "no-store, private",
                    },
                ) from exc

            response.headers["Cache-Control"] = "no-store, private"

            return response

        return handler


router = APIRouter(
    prefix="/api/v1/admin",
    tags=["Administration"],
    route_class=AdminRoute,
)


UserManager = Annotated[
    User,
    Depends(
        require_permission(
            Permission.MANAGE_USERS
        )
    ),
]

ResourceManager = Annotated[
    User,
    Depends(
        require_permission(
            Permission.MANAGE_RESOURCES
        )
    ),
]

AuthSession = Annotated[
    Session,
    Depends(get_auth_session),
]

PageLimit = Annotated[
    int,
    Query(ge=1, le=50),
]

PageOffset = Annotated[
    int,
    Query(ge=0, le=10000),
]


NO_CACHE = {
    "Cache-Control": "no-store, private",
}


def admin_error(
    status: int,
    detail: str,
) -> HTTPException:

    return HTTPException(
        status_code=status,
        detail=detail,
        headers=NO_CACHE,
    )


def check_access(
    actor: User,
    permission: Permission,
) -> None:

    try:

        require_admin_permission(
            actor,
            permission,
        )

    except ResourceAccessDenied as exc:

        raise admin_error(
            403,
            "Administration access is not permitted.",
        ) from exc


@router.get(
    "/users",
    response_model=UserListResponse,
)
def read_users(
    actor: UserManager,
    session: AuthSession,
    response: Response,
    limit: PageLimit = 20,
    offset: PageOffset = 0,
) -> UserListResponse:

    check_access(
        actor,
        Permission.MANAGE_USERS,
    )

    result = list_users(
        session,
        actor,
        limit,
        offset,
    )

    response.headers.update(NO_CACHE)

    return result


@router.post(
    "/users",
    response_model=ManagedUser,
    status_code=201,
)
def provision_user(
    payload: CreateUserRequest,
    actor: UserManager,
    session: AuthSession,
    response: Response,
) -> ManagedUser:

    check_access(
        actor,
        Permission.MANAGE_USERS,
    )

    try:

        user = create_user(
            session,
            payload.email,
            payload.password.get_secret_value(),
            role=payload.role,
        )

    except ValueError as exc:

        session.rollback()

        raise admin_error(
            409,
            "Unable to create the account. The email may already be registered.",
        ) from exc

    response.headers.update(NO_CACHE)

    return ManagedUser.model_validate(user)


@router.patch(
    "/users/{user_id}",
    response_model=ManagedUser,
)
def change_user(
    user_id: UUID,
    payload: UpdateUserRequest,
    actor: UserManager,
    session: AuthSession,
    response: Response,
) -> ManagedUser:

    check_access(
        actor,
        Permission.MANAGE_USERS,
    )

    try:

        result = update_user(
            session,
            actor,
            str(user_id),
            payload,
        )

    except AdminUserNotFound as exc:

        raise admin_error(
            404,
            "User not found.",
        ) from exc

    except AdminConflict as exc:

        raise admin_error(
            409,
            str(exc),
        ) from exc

    except ResourceAccessDenied as exc:

        raise admin_error(
            403,
            "Administration access is not permitted.",
        ) from exc

    response.headers.update(NO_CACHE)

    return result


@router.get(
    "/resources",
    response_model=ResourceListResponse,
)
def read_resources(
    actor: ResourceManager,
    session: AuthSession,
    response: Response,
    limit: PageLimit = 20,
    offset: PageOffset = 0,
) -> ResourceListResponse:

    check_access(
        actor,
        Permission.MANAGE_RESOURCES,
    )

    result = list_resources(
        session,
        actor,
        limit,
        offset,
    )

    response.headers.update(NO_CACHE)

    return result


@router.get(
    "/resources/{resource_id}/grants",
    response_model=GrantListResponse,
)
def read_grants(
    resource_id: UUID,
    actor: ResourceManager,
    session: AuthSession,
    response: Response,
    limit: PageLimit = 20,
    offset: PageOffset = 0,
) -> GrantListResponse:

    check_access(
        actor,
        Permission.MANAGE_RESOURCES,
    )

    try:

        result = list_resource_grants(
            session,
            actor,
            str(resource_id),
            limit,
            offset,
        )

    except ResourceNotFound as exc:

        raise admin_error(
            404,
            "Resource not found.",
        ) from exc

    response.headers.update(NO_CACHE)

    return result


@router.put(
    "/resources/{resource_id}/grants/{user_id}",
    response_model=ManagedGrant,
)
def grant_access(
    resource_id: UUID,
    user_id: UUID,
    actor: ResourceManager,
    session: AuthSession,
    response: Response,
) -> ManagedGrant:

    check_access(
        actor,
        Permission.MANAGE_RESOURCES,
    )

    try:

        grant = grant_resource_access(
            session,
            actor,
            str(resource_id),
            str(user_id),
        )

        target = session.get(
            User,
            str(user_id),
        )

        if target is None:

            raise admin_error(
                404,
                "Target user not found.",
            )

        result = build_grant_response(
            grant,
            target,
        )

    except ResourceNotFound as exc:

        raise admin_error(
            404,
            "Resource not found.",
        ) from exc

    except ResourceAccessDenied as exc:

        raise admin_error(
            403,
            "Resource management is not permitted.",
        ) from exc

    except ValueError as exc:

        session.rollback()

        raise admin_error(
            409,
            "Unable to grant access to the selected user.",
        ) from exc

    response.headers.update(NO_CACHE)

    return result


@router.delete(
    "/resources/{resource_id}/grants/{user_id}",
    response_model=RevokeGrantResponse,
)
def revoke_access(
    resource_id: UUID,
    user_id: UUID,
    actor: ResourceManager,
    session: AuthSession,
    response: Response,
) -> RevokeGrantResponse:

    check_access(
        actor,
        Permission.MANAGE_RESOURCES,
    )

    try:

        revoked = revoke_resource_access(
            session,
            actor,
            str(resource_id),
            str(user_id),
        )

    except ResourceNotFound as exc:

        raise admin_error(
            404,
            "Resource not found.",
        ) from exc

    except ResourceAccessDenied as exc:

        raise admin_error(
            403,
            "Resource management is not permitted.",
        ) from exc

    response.headers.update(NO_CACHE)

    return RevokeGrantResponse(
        resource_id=str(resource_id),
        user_id=str(user_id),
        revoked=revoked,
    )
