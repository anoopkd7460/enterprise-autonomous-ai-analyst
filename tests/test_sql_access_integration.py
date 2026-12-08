"""PostgreSQL integration tests for SQL resource isolation."""

from uuid import uuid4

import pytest
from sqlalchemy.orm import Session

from app.auth.auth_db import auth_engine
from app.auth.models import User
from app.auth.resource_models import (
    Resource,
    ResourceGrant,
    ResourceType,
)
from app.auth.sql_access import get_authorized_sql_tables


@pytest.fixture
def resource_test_data():
    """
    Create isolated PostgreSQL test records.

    The surrounding transaction is rolled back so no
    test users, resources or grants are permanently stored.
    """

    with auth_engine.connect() as connection:
        transaction = connection.begin()

        session = Session(
            bind=connection,
            autoflush=False,
            expire_on_commit=False,
            join_transaction_mode="create_savepoint",
        )

        def create_user(role="analyst", active=True):
            user_id = str(uuid4())

            user = User(
                id=user_id,
                email=f"{user_id}@example.invalid",
                password_hash="integration-test-only",
                role=role,
                is_active=active,
            )

            session.add(user)
            session.flush()

            return user

        try:
            owner = create_user()
            assigned = create_user()
            unassigned = create_user()
            admin = create_user(role="admin")
            inactive = create_user(active=False)

            resource = Resource(
                id=str(uuid4()),
                resource_type=ResourceType.SQL_TABLE.value,
                resource_key="public.sales",
                owner_id=owner.id,
            )

            session.add(resource)
            session.flush()

            grant = ResourceGrant(
                id=str(uuid4()),
                resource_id=resource.id,
                user_id=assigned.id,
            )

            session.add(grant)
            session.flush()

            yield {
                "session": session,
                "owner": owner,
                "assigned": assigned,
                "unassigned": unassigned,
                "admin": admin,
                "inactive": inactive,
                "resource": resource,
                "grant": grant,
            }

        finally:
            session.close()

            if transaction.is_active:
                transaction.rollback()


def test_owner_can_access_sql_table(resource_test_data):
    data = resource_test_data

    result = get_authorized_sql_tables(
        data["session"],
        data["owner"],
    )

    assert result == frozenset({"public.sales"})


def test_explicit_grant_allows_sql_access(resource_test_data):
    data = resource_test_data

    result = get_authorized_sql_tables(
        data["session"],
        data["assigned"],
    )

    assert result == frozenset({"public.sales"})


def test_unassigned_user_is_denied(resource_test_data):
    data = resource_test_data

    result = get_authorized_sql_tables(
        data["session"],
        data["unassigned"],
    )

    assert result == frozenset()


def test_admin_has_no_automatic_data_access(resource_test_data):
    data = resource_test_data

    result = get_authorized_sql_tables(
        data["session"],
        data["admin"],
    )

    assert result == frozenset()


def test_inactive_user_is_denied(resource_test_data):
    data = resource_test_data

    result = get_authorized_sql_tables(
        data["session"],
        data["inactive"],
    )

    assert result == frozenset()


def test_revoked_grant_removes_access(resource_test_data):
    data = resource_test_data

    session = data["session"]

    session.delete(data["grant"])
    session.flush()
    session.expire_all()

    result = get_authorized_sql_tables(
        session,
        data["assigned"],
    )

    assert result == frozenset()
