"""Business-source administration and request-scoped authorization."""

import json
import os
from contextlib import contextmanager
from typing import Annotated, Iterator
from uuid import UUID, uuid4

from cryptography.fernet import Fernet
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.admin_routes import AdminRoute
from app.auth.auth_db import get_auth_session
from app.auth.models import User
from app.auth.permissions import Permission, require_permission
from app.auth.resource_models import BusinessSource, Resource, ResourceType
from app.auth.resource_service import (
    get_authorized_resource_identifiers,
    has_resource_access,
)
from app.database.sources import Source, current, describe

router = APIRouter(prefix="/api/v1/sources", route_class=AdminRoute)
Manager = Annotated[User, Depends(require_permission(Permission.MANAGE_RESOURCES))]
Analyst = Annotated[User, Depends(require_permission(Permission.RUN_ANALYSIS))]
DB = Annotated[Session, Depends(get_auth_session)]


class Registration(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)
    name: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$")
    config: Source


def seal(key: str, config: Source) -> str:
    payload = config.model_dump(mode="json")
    payload["password"] = config.password.get_secret_value()
    return (
        Fernet(os.environ["SOURCE_KEY"])
        .encrypt(json.dumps([key, payload]).encode())
        .decode()
    )


def unseal(row: BusinessSource) -> Source:
    try:
        key, payload = json.loads(
            Fernet(os.environ["SOURCE_KEY"]).decrypt(row.encrypted.encode())
        )
        if key != row.id:
            raise ValueError()
        return Source.model_validate(payload)
    except Exception:
        raise HTTPException(503, "Source unavailable") from None


@contextmanager
def selected(
    session: Session, user: User, source_id: UUID | None, default: frozenset[str]
) -> Iterator[frozenset[str]]:
    config = None
    if source_id is not None:
        key = str(source_id)
        row = session.get(BusinessSource, key)
        if not row or not row.enabled or not has_resource_access(session, user, key):
            raise HTTPException(403, "Source access denied")
        config = unseal(row)
        try:
            config.check_destination()
        except PermissionError:
            raise HTTPException(403, "Source unavailable") from None
    token = current.set(config)
    try:
        yield config.allowed if config else default
    finally:
        current.reset(token)


@router.get("")
def list_sources(session: DB, user: Analyst):
    ids = get_authorized_resource_identifiers(session, user, ResourceType.SOURCE)
    rows = session.execute(
        select(Resource, BusinessSource)
        .join(BusinessSource, Resource.id == BusinessSource.id)
        .where(Resource.id.in_(ids), BusinessSource.enabled.is_(True))
        .order_by(Resource.resource_key)
    )
    return [
        {"id": r.id, "name": r.resource_key, "owned": r.owner_id == user.id}
        for r, _ in rows
    ]


def verify(config: Source) -> None:
    try:
        describe(config)
    except Exception:
        raise HTTPException(422, "Connection or schema check failed") from None


@router.post("/test")
def test_connection(body: Registration, user: Manager):
    verify(body.config)
    return {"ok": True}


def save(session: Session, row: BusinessSource, config: Source):
    verify(config)
    try:
        row.encrypted = seal(row.id, config)
        session.add(row)
        session.commit()
    except IntegrityError:
        session.rollback()
        raise HTTPException(409, "Source already exists") from None
    except Exception:
        session.rollback()
        raise HTTPException(503, "Unable to store source") from None
    return {"ok": True}


@router.post("")
def register(body: Registration, session: DB, user: Manager):
    key = str(uuid4())
    session.add(
        Resource(
            id=key, owner_id=user.id, resource_type="source", resource_key=body.name
        )
    )
    try:
        session.flush()
    except IntegrityError:
        session.rollback()
        raise HTTPException(409, "Source name already exists") from None
    return save(session, BusinessSource(id=key), body.config)


def owned(session: Session, user: User, source_id: UUID) -> BusinessSource:
    row = session.scalar(
        select(BusinessSource)
        .join(Resource)
        .where(
            BusinessSource.id == str(source_id),
            Resource.owner_id == user.id,
            BusinessSource.enabled.is_(True),
        )
        .with_for_update()
    )
    if not row:
        raise HTTPException(403, "Source management denied")
    return row


@router.put("/{source_id}")
def update(source_id: UUID, body: Registration, session: DB, user: Manager):
    row = owned(session, user, source_id)
    before = unseal(row)
    if (before.engine, before.database, set(before.tables)) != (
        body.config.engine,
        body.config.database,
        set(body.config.tables),
    ) or session.get(Resource, row.id).resource_key != body.name:
        raise HTTPException(409, "Register a separate data scope")
    if before.target != body.config.target:
        raise HTTPException(409, "Register a separate destination")
    return save(session, row, body.config)


@router.delete("/{source_id}")
def disable(source_id: UUID, session: DB, user: Manager):
    row = owned(session, user, source_id)
    row.enabled = False
    row.encrypted = ""
    session.commit()
    return {"ok": True}
