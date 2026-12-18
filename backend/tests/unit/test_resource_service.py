
"""Tests for resource ownership and authorization."""

from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from app.auth.resource_models import ResourceType
from app.auth.resource_service import (
    ResourceAccessDenied,
    can_manage_resource,
    can_read_resource,
    has_resource_access,
    register_resource,
    require_resource_access,
)


def make_user(user_id, role="analyst", active=True):
    return SimpleNamespace(
        id=user_id,
        role=role,
        is_active=active,
    )


def make_resource(owner_id="owner-1"):
    return SimpleNamespace(
        id="resource-1",
        owner_id=owner_id,
        resource_type="document",
        resource_key="report.pdf",
    )


def test_owner_can_read_resource():
    user = make_user("owner-1")
    resource = make_resource()

    assert can_read_resource(user, resource)


def test_unassigned_user_cannot_read():
    user = make_user("other-user")
    resource = make_resource()

    assert not can_read_resource(user, resource)


def test_explicit_grant_allows_read():
    user = make_user("other-user")
    resource = make_resource()

    assert can_read_resource(
        user,
        resource,
        has_grant=True,
    )


def test_inactive_user_is_denied():
    user = make_user(
        "owner-1",
        active=False,
    )

    assert not can_read_resource(
        user,
        make_resource(),
        has_grant=True,
    )


def test_admin_can_manage_resource():
    admin = make_user(
        "admin-1",
        role="admin",
    )

    assert can_manage_resource(
        admin,
        make_resource(),
    )


def test_admin_does_not_automatically_read():
    admin = make_user(
        "admin-1",
        role="admin",
    )

    assert not can_read_resource(
        admin,
        make_resource(),
    )


def test_database_access_denied_without_grant():
    session = MagicMock()
    session.get.return_value = make_resource()
    session.scalar.return_value = None

    user = make_user("other-user")

    assert not has_resource_access(
        session,
        user,
        "resource-1",
    )

    with pytest.raises(ResourceAccessDenied):
        require_resource_access(
            session,
            user,
            "resource-1",
        )


def test_registration_rejects_inactive_owner():
    session = MagicMock()
    owner = make_user(
        "owner-1",
        active=False,
    )

    with pytest.raises(ResourceAccessDenied):
        register_resource(
            session,
            owner,
            ResourceType.DOCUMENT,
            "report.pdf",
        )

    session.add.assert_not_called()


def test_registration_rejects_invalid_type():
    session = MagicMock()
    owner = make_user("owner-1")

    with pytest.raises(ValueError):
        register_resource(
            session,
            owner,
            "invalid_type",
            "report.pdf",
        )


def test_registration_rejects_empty_key():
    session = MagicMock()
    owner = make_user("owner-1")

    with pytest.raises(ValueError):
        register_resource(
            session,
            owner,
            ResourceType.DOCUMENT,
            " ",
        )
