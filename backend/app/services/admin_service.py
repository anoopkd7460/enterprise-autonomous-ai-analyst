"""Administrative user and resource management."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.admin_schemas import (
    GrantListResponse,
    ManagedGrant,
    ManagedResource,
    ManagedUser,
    ResourceListResponse,
    UpdateUserRequest,
    UserListResponse,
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
    get_resource,
)

from app.services.document_library import (
    read_document_filename,
)


class AdminUserNotFound(LookupError):
    """The selected user does not exist."""


class AdminConflict(ValueError):
    """The requested account change is not permitted."""


def require_admin_permission(
    user: User,
    permission: Permission,
) -> None:

    if (
        not user.is_active
        or not has_permission(user, permission)
    ):
        raise ResourceAccessDenied(
            "Administration access is not permitted."
        )


def list_users(
    session: Session,
    actor: User,
    limit: int,
    offset: int,
) -> UserListResponse:

    require_admin_permission(
        actor,
        Permission.MANAGE_USERS,
    )

    users = session.scalars(
        select(User)
        .order_by(User.email, User.id)
        .offset(offset)
        .limit(limit + 1)
    ).all()

    return UserListResponse(
        users=[
            ManagedUser.model_validate(user)
            for user in users[:limit]
        ],
        limit=limit,
        offset=offset,
        has_more=len(users) > limit,
    )


def update_user(
    session: Session,
    actor: User,
    user_id: str,
    changes: UpdateUserRequest,
) -> ManagedUser:

    require_admin_permission(
        actor,
        Permission.MANAGE_USERS,
    )

    actor_id = actor.id

    try:

        # Serialize account changes across current administrators.
        admins = session.scalars(
            select(User)
            .where(User.role == "admin")
            .order_by(User.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        ).all()

        current_actor = next(
            (
                user
                for user in admins
                if user.id == actor_id
            ),
            None,
        )

        if current_actor is None:
            raise ResourceAccessDenied(
                "Administration access is not permitted."
            )

        require_admin_permission(
            current_actor,
            Permission.MANAGE_USERS,
        )

        target = session.scalar(
            select(User)
            .where(User.id == user_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )

        if target is None:
            raise AdminUserNotFound(
                "User not found."
            )

        next_role = (
            changes.role
            if changes.role is not None
            else target.role
        )

        next_active = (
            changes.is_active
            if changes.is_active is not None
            else target.is_active
        )

        if target.id == current_actor.id:

            if (
                next_role != "admin"
                or not next_active
            ):
                raise AdminConflict(
                    "You cannot deactivate or demote your own account."
                )

        if (
            target.role == "admin"
            and target.is_active
            and (
                next_role != "admin"
                or not next_active
            )
        ):

            remaining = any(
                user.id != target.id
                and user.is_active
                for user in admins
            )

            if not remaining:
                raise AdminConflict(
                    "At least one active administrator is required."
                )

        target.role = next_role
        target.is_active = next_active

        session.flush()

        result = ManagedUser.model_validate(
            target
        )

        session.commit()

        return result

    except Exception:

        session.rollback()
        raise


def list_resources(
    session: Session,
    actor: User,
    limit: int,
    offset: int,
) -> ResourceListResponse:

    require_admin_permission(
        actor,
        Permission.MANAGE_RESOURCES,
    )

    grant_count = (
        select(func.count(ResourceGrant.id))
        .where(
            ResourceGrant.resource_id == Resource.id
        )
        .correlate(Resource)
        .scalar_subquery()
    )

    statement = (
        select(
            Resource,
            User.email,
            grant_count,
        )
        .join(
            User,
            User.id == Resource.owner_id,
        )
        .order_by(Resource.id)
        .offset(offset)
        .limit(limit + 1)
    )

    rows = session.execute(
        statement
    ).all()

    resources = []

    for resource, owner_email, count in rows[:limit]:

        if resource.resource_type == ResourceType.DOCUMENT.value:

            name = (
                read_document_filename(resource.id)
                or "Document metadata unavailable"
            )

        elif resource.resource_type in (ResourceType.SQL_TABLE.value, ResourceType.SOURCE.value):

            name = resource.resource_key

        else:

            name = "Registered dataset"

        resources.append(
            ManagedResource(
                id=resource.id,
                resource_type=resource.resource_type,
                name=name,
                owner_id=resource.owner_id,
                owner_email=owner_email,
                grant_count=count,
            )
        )

    return ResourceListResponse(
        resources=resources,
        limit=limit,
        offset=offset,
        has_more=len(rows) > limit,
    )


def build_grant_response(
    grant: ResourceGrant,
    user: User,
) -> ManagedGrant:

    return ManagedGrant(
        resource_id=grant.resource_id,
        user_id=user.id,
        user_email=user.email,
        user_role=user.role,
        user_is_active=user.is_active,
    )


def list_resource_grants(
    session: Session,
    actor: User,
    resource_id: str,
    limit: int,
    offset: int,
) -> GrantListResponse:

    require_admin_permission(
        actor,
        Permission.MANAGE_RESOURCES,
    )

    get_resource(
        session,
        resource_id,
    )

    statement = (
        select(ResourceGrant, User)
        .join(
            User,
            User.id == ResourceGrant.user_id,
        )
        .where(
            ResourceGrant.resource_id == resource_id
        )
        .order_by(User.email, User.id)
        .offset(offset)
        .limit(limit + 1)
    )

    rows = session.execute(
        statement
    ).all()

    return GrantListResponse(
        resource_id=resource_id,
        grants=[
            build_grant_response(grant, user)
            for grant, user in rows[:limit]
        ],
        limit=limit,
        offset=offset,
        has_more=len(rows) > limit,
    )
