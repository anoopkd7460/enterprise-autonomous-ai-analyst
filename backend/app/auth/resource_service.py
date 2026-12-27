
"""
Resource ownership and access-control service.

Access decisions are made by trusted application code.
The AI agents must not bypass these checks.
"""

from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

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


class ResourceAccessDenied(PermissionError):
    """The user is not authorized for this resource."""


class ResourceNotFound(LookupError):
    """The requested resource does not exist."""


def can_manage_resource(
    user: User,
    resource: Resource,
) -> bool:
    """Check ownership or resource-management permission."""

    if not user.is_active:
        return False

    return (
        user.id == resource.owner_id
        or has_permission(
            user,
            Permission.MANAGE_RESOURCES,
        )
    )


def can_read_resource(
    user: User,
    resource: Resource,
    has_grant: bool = False,
) -> bool:
    """Check whether a user may read a protected resource."""

    if not user.is_active:
        return False

    if user.id == resource.owner_id:
        return True

    return has_grant


def get_resource(
    session: Session,
    resource_id: str,
) -> Resource:
    """Retrieve a registered resource or raise an error."""

    resource = session.get(
        Resource,
        resource_id,
    )

    if resource is None:
        raise ResourceNotFound(
            "Resource not found"
        )

    return resource


def register_resource(
    session: Session,
    owner: User,
    resource_type: ResourceType,
    resource_key: str,
) -> Resource:
    """
    Register a resource for its authenticated owner.

    The caller must first verify that this user is
    actually entitled to register the underlying data.
    """

    if not owner.is_active:
        raise ResourceAccessDenied(
            "Inactive users cannot register resources"
        )

    if not isinstance(resource_type, ResourceType):
        raise ValueError(
            "Invalid resource type"
        )

    if not isinstance(resource_key, str):
        raise ValueError(
            "Resource key must be a string"
        )

    resource_key = resource_key.strip()

    if not resource_key or len(resource_key) > 512:
        raise ValueError(
            "Invalid resource key"
        )

    resource = Resource(
        owner_id=owner.id,
        resource_type=resource_type.value,
        resource_key=resource_key,
    )

    session.add(resource)

    try:
        session.commit()
        session.refresh(resource)
    except IntegrityError as exc:
        session.rollback()
        raise ValueError(
            "Resource already registered or invalid"
        ) from exc

    return resource


def has_resource_access(
    session: Session,
    user: User,
    resource_id: str,
) -> bool:
    """Check resource ownership or an explicit read grant."""

    if not user.is_active:
        return False

    resource = session.get(
        Resource,
        resource_id,
    )

    if resource is None:
        return False

    if user.id == resource.owner_id:
        return True

    grant = session.scalar(
        select(ResourceGrant).where(
            ResourceGrant.resource_id == resource.id,
            ResourceGrant.user_id == user.id,
        )
    )

    return can_read_resource(
        user,
        resource,
        has_grant=grant is not None,
    )


def require_resource_access(
    session: Session,
    user: User,
    resource_id: str,
) -> Resource:
    """Return an authorized resource; otherwise deny access."""

    if not has_resource_access(
        session,
        user,
        resource_id,
    ):
        raise ResourceAccessDenied(
            "Resource access denied"
        )

    return get_resource(
        session,
        resource_id,
    )


def grant_resource_access(
    session: Session,
    acting_user: User,
    resource_id: str,
    target_user_id: str,
) -> ResourceGrant:
    """Grant read access to another active user."""

    resource = get_resource(
        session,
        resource_id,
    )

    if not can_manage_resource(
        acting_user,
        resource,
    ):
        raise ResourceAccessDenied(
            "Cannot manage this resource"
        )

    target_user = session.get(
        User,
        target_user_id,
    )

    if target_user is None or not target_user.is_active:
        raise ValueError(
            "Target user is unavailable"
        )

    if target_user.id == resource.owner_id:
        raise ValueError(
            "Resource owner already has access"
        )

    existing = session.scalar(
        select(ResourceGrant).where(
            ResourceGrant.resource_id == resource.id,
            ResourceGrant.user_id == target_user.id,
        )
    )

    if existing is not None:
        return existing

    grant = ResourceGrant(
        resource_id=resource.id,
        user_id=target_user.id,
    )

    session.add(grant)

    try:
        session.commit()
        session.refresh(grant)
    except IntegrityError as exc:
        session.rollback()
        raise ValueError(
            "Unable to create resource grant"
        ) from exc

    return grant


def revoke_resource_access(
    session: Session,
    acting_user: User,
    resource_id: str,
    target_user_id: str,
) -> bool:
    """Remove an existing access grant."""

    resource = get_resource(
        session,
        resource_id,
    )

    if not can_manage_resource(
        acting_user,
        resource,
    ):
        raise ResourceAccessDenied(
            "Cannot manage this resource"
        )

    grant = session.scalar(
        select(ResourceGrant).where(
            ResourceGrant.resource_id == resource.id,
            ResourceGrant.user_id == target_user_id,
        )
    )

    if grant is None:
        return False

    session.delete(grant)
    session.commit()

    return True


def get_authorized_resource_identifiers(
    session: Session,
    user: User,
    resource_type: ResourceType,
) -> frozenset[str]:
    """Resolve readable resources for an authenticated user."""

    if not isinstance(resource_type, ResourceType):
        raise ValueError("Invalid resource type")

    if not user.is_active or not user.id:
        return frozenset()

    identifier = (
        Resource.resource_key
        if resource_type == ResourceType.SQL_TABLE
        else Resource.id
    )

    statement = (
        select(identifier)
        .outerjoin(
            ResourceGrant,
            and_(
                ResourceGrant.resource_id == Resource.id,
                ResourceGrant.user_id == user.id,
            ),
        )
        .where(
            Resource.resource_type == resource_type.value,
            or_(
                Resource.owner_id == user.id,
                ResourceGrant.user_id == user.id,
            ),
        )
        .distinct()
    )

    identifiers = session.scalars(statement).all()

    return frozenset(identifiers)
