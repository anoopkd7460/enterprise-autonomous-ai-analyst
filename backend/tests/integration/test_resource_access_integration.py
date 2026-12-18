"""PostgreSQL integration tests for resource isolation."""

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
from app.auth.resource_service import (
    get_authorized_resource_identifiers,
)


@pytest.fixture
def resource_context():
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

        def create_resource(owner, resource_type):
            resource = Resource(
                id=str(uuid4()),
                resource_type=resource_type.value,
                resource_key=str(uuid4()),
                owner_id=owner.id,
            )

            session.add(resource)
            session.flush()

            return resource

        try:
            owner = create_user()
            assigned = create_user()
            unassigned = create_user()
            admin = create_user(role="admin")
            inactive = create_user(active=False)

            document = create_resource(
                owner,
                ResourceType.DOCUMENT,
            )

            dataset = create_resource(
                owner,
                ResourceType.DATASET,
            )

            private_document = create_resource(
                unassigned,
                ResourceType.DOCUMENT,
            )

            grant = ResourceGrant(
                resource_id=document.id,
                user_id=assigned.id,
            )

            inactive_grant = ResourceGrant(
                resource_id=document.id,
                user_id=inactive.id,
            )

            session.add_all([
                grant,
                inactive_grant,
            ])

            session.flush()

            yield {
                "session": session,
                "owner": owner,
                "assigned": assigned,
                "unassigned": unassigned,
                "admin": admin,
                "inactive": inactive,
                "document": document,
                "dataset": dataset,
                "private_document": private_document,
                "grant": grant,
            }

        finally:
            session.close()

            if transaction.is_active:
                transaction.rollback()


def resolve(context, user, resource_type):
    return get_authorized_resource_identifiers(
        context["session"],
        context[user],
        resource_type,
    )


def test_owner_receives_owned_document(resource_context):
    context = resource_context

    assert resolve(
        context,
        "owner",
        ResourceType.DOCUMENT,
    ) == frozenset({
        context["document"].id,
    })


def test_document_grant_allows_access(resource_context):
    context = resource_context

    assert resolve(
        context,
        "assigned",
        ResourceType.DOCUMENT,
    ) == frozenset({
        context["document"].id,
    })


def test_unassigned_user_sees_only_own_documents(
    resource_context,
):
    context = resource_context

    assert resolve(
        context,
        "unassigned",
        ResourceType.DOCUMENT,
    ) == frozenset({
        context["private_document"].id,
    })


def test_admin_has_no_implicit_document_access(
    resource_context,
):
    assert resolve(
        resource_context,
        "admin",
        ResourceType.DOCUMENT,
    ) == frozenset()


def test_inactive_user_cannot_use_document_grant(
    resource_context,
):
    assert resolve(
        resource_context,
        "inactive",
        ResourceType.DOCUMENT,
    ) == frozenset()


def test_document_grant_does_not_allow_dataset_access(
    resource_context,
):
    assert resolve(
        resource_context,
        "assigned",
        ResourceType.DATASET,
    ) == frozenset()


def test_owner_receives_owned_dataset(resource_context):
    context = resource_context

    assert resolve(
        context,
        "owner",
        ResourceType.DATASET,
    ) == frozenset({
        context["dataset"].id,
    })


def test_revoked_document_grant_removes_access(
    resource_context,
):
    context = resource_context
    session = context["session"]

    session.delete(context["grant"])
    session.flush()

    assert resolve(
        context,
        "assigned",
        ResourceType.DOCUMENT,
    ) == frozenset()
