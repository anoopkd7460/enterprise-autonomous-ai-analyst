from uuid import uuid4

import pytest

from fastapi.testclient import TestClient

from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.main import app

from app.auth.auth_db import (
    AuthBase,
    get_auth_session,
)

from app.auth.dependencies import (
    get_current_user,
)

from app.auth.document_models import (
    DocumentCleanupJob,
)

from app.auth.models import User

from app.auth.resource_models import (
    Resource,
    ResourceGrant,
    ResourceType,
)

from app.auth.resource_service import (
    get_authorized_resource_identifiers,
)

from app.services.document_lifecycle import (
    retry_pending_document_cleanup,
)


ENDPOINT = "/api/v1/documents"


class FakeCollection:

    def __init__(self):

        self.records = {}

        self.fail_get = False

        self.fail_delete = False

        self.delete_calls = []

        self.get_calls = []

    def add_document(
        self,
        resource_id,
        filename,
    ):

        self.records[resource_id] = {
            "resource_id": resource_id,
            "source": filename,
            "chunk_index": 0,
        }

    def get(
        self,
        *,
        where,
        limit,
        include,
    ):

        self.get_calls.append(where.copy())

        if self.fail_get:

            raise RuntimeError(
                "Private storage diagnostic"
            )

        resource_id = where["resource_id"]

        metadata = self.records.get(
            resource_id
        )

        if metadata is None:

            return {
                "ids": [],
                "metadatas": [],
            }

        return {
            "ids": [
                resource_id + ":0"
            ],
            "metadatas": [
                metadata.copy()
            ],
        }

    def delete(
        self,
        *,
        where,
    ):

        resource_id = where["resource_id"]

        self.delete_calls.append(
            resource_id
        )

        if self.fail_delete:

            raise RuntimeError(
                "Private storage deletion diagnostic"
            )

        self.records.pop(
            resource_id,
            None,
        )


@pytest.fixture
def document_env(monkeypatch):

    engine = create_engine(
        "sqlite://",

        connect_args={
            "check_same_thread": False,
        },

        poolclass=StaticPool,
    )

    AuthBase.metadata.create_all(
        engine
    )

    vector_store = FakeCollection()

    monkeypatch.setattr(
        "app.services.document_library.collection",
        vector_store,
    )

    monkeypatch.setattr(
        "app.services.document_lifecycle.collection",
        vector_store,
    )

    with Session(
        engine,
        expire_on_commit=False,
    ) as session:

        users = {}

        for name, role in [
            ("owner", "analyst"),
            ("granted", "analyst"),
            ("stranger", "analyst"),
            ("admin", "admin"),
            ("viewer", "viewer"),
        ]:

            user = User(
                id=str(uuid4()),

                email=(
                    f"{name}@example.invalid"
                ),

                password_hash="test-only",

                role=role,

                is_active=True,
            )

            session.add(user)

            users[name] = user

        session.flush()

        resources = {}

        for name, owner in [
            ("report", "owner"),
            ("private", "stranger"),
            ("other", "owner"),
        ]:

            resource_id = str(uuid4())

            resource = Resource(

                id=resource_id,

                owner_id=users[owner].id,

                resource_type=(
                    ResourceType.DOCUMENT.value
                ),

                resource_key=resource_id,
            )

            session.add(resource)

            resources[name] = resource_id

            vector_store.add_document(
                resource_id,
                f"{name}.pdf",
            )

        sql_resource = Resource(

            id=str(uuid4()),

            owner_id=users["owner"].id,

            resource_type=(
                ResourceType.SQL_TABLE.value
            ),

            resource_key="public.sales",
        )

        session.add(sql_resource)

        resources["sql"] = sql_resource.id

        session.flush()

        for name in [
            "granted",
            "viewer",
        ]:

            session.add(
                ResourceGrant(
                    resource_id=resources["report"],
                    user_id=users[name].id,
                )
            )

        session.commit()

        def get_test_session():

            with Session(
                engine,
                expire_on_commit=False,
            ) as request_session:

                yield request_session

        monkeypatch.setitem(
            app.dependency_overrides,
            get_auth_session,
            get_test_session,
        )

        actor = {
            "name": "owner",
        }

        monkeypatch.setitem(
            app.dependency_overrides,
            get_current_user,
            lambda: users[actor["name"]],
        )

        with TestClient(app) as client:

            yield {
                "client": client,
                "session": session,
                "users": users,
                "resources": resources,
                "store": vector_store,
                "actor": actor,
            }

    engine.dispose()


def switch_user(env, name):

    env["actor"]["name"] = name


def document_url(env, name="report"):

    return (
        ENDPOINT
        + "/"
        + env["resources"][name]
    )


def listed_ids(response):

    assert response.status_code == 200

    return {
        item["resource_id"]
        for item in response.json()["documents"]
    }


def test_owner_lists_only_owned_documents(
    document_env,
):

    env = document_env

    response = env["client"].get(
        ENDPOINT
    )

    assert listed_ids(response) == {

        env["resources"]["report"],

        env["resources"]["other"],

    }


def test_granted_user_lists_shared_document(
    document_env,
):

    env = document_env

    switch_user(env, "granted")

    response = env["client"].get(
        ENDPOINT
    )

    assert listed_ids(response) == {
        env["resources"]["report"],
    }


def test_unrelated_user_cannot_list_other_documents(
    document_env,
):

    env = document_env

    switch_user(env, "stranger")

    response = env["client"].get(
        ENDPOINT
    )

    assert listed_ids(response) == {
        env["resources"]["private"],
    }


def test_admin_does_not_receive_automatic_read_access(
    document_env,
):

    env = document_env

    switch_user(env, "admin")

    response = env["client"].get(
        ENDPOINT
    )

    assert listed_ids(response) == set()

    assert env["store"].get_calls == []


def test_viewer_can_read_granted_document_metadata(
    document_env,
):

    env = document_env

    switch_user(env, "viewer")

    response = env["client"].get(
        document_url(env)
    )

    assert response.status_code == 200

    assert response.json()["access"] == "granted"

    assert response.json()["can_delete"] is False


def test_document_metadata_contains_only_public_fields(
    document_env,
):

    env = document_env

    response = env["client"].get(
        document_url(env)
    )

    assert response.status_code == 200

    data = response.json()

    assert data["filename"] == "report.pdf"

    assert data["status"] == "available"

    assert data["access"] == "owner"

    assert set(data) == {
        "resource_id",
        "filename",
        "status",
        "access",
        "can_delete",
    }


def test_granted_metadata_cannot_be_deleted(
    document_env,
):

    env = document_env

    switch_user(env, "granted")

    response = env["client"].get(
        document_url(env)
    )

    assert response.status_code == 200

    assert response.json()["can_delete"] is False


def test_unrelated_document_lookup_is_hidden(
    document_env,
):

    env = document_env

    switch_user(env, "stranger")

    response = env["client"].get(
        document_url(env)
    )

    assert response.status_code == 404

    assert env["store"].get_calls == []


def test_admin_document_lookup_requires_read_access(
    document_env,
):

    env = document_env

    switch_user(env, "admin")

    response = env["client"].get(
        document_url(env)
    )

    assert response.status_code == 404


def test_invalid_resource_id_is_rejected(
    document_env,
):

    response = document_env["client"].get(
        ENDPOINT + "/invalid-id"
    )

    assert response.status_code == 404


def test_sql_resource_is_not_a_document(
    document_env,
):

    env = document_env

    response = env["client"].get(
        document_url(env, "sql")
    )

    assert response.status_code == 404


def test_document_pagination(
    document_env,
):

    env = document_env

    first = env["client"].get(
        ENDPOINT,
        params={
            "limit": 1,
            "offset": 0,
        },
    )

    second = env["client"].get(
        ENDPOINT,
        params={
            "limit": 1,
            "offset": 1,
        },
    )

    assert first.status_code == 200

    assert second.status_code == 200

    assert first.json()["has_more"] is True

    assert second.json()["has_more"] is False

    assert listed_ids(first).isdisjoint(
        listed_ids(second)
    )


@pytest.mark.parametrize(
    "params",
    [
        {"limit": 0},
        {"limit": 51},
        {"offset": -1},
        {"offset": 10001},
    ],
)
def test_invalid_pagination(
    document_env,
    params,
):

    response = document_env["client"].get(
        ENDPOINT,
        params=params,
    )

    assert response.status_code == 422


def test_document_metadata_is_not_cached(
    document_env,
):

    response = document_env["client"].get(
        ENDPOINT
    )

    assert "no-store" in response.headers[
        "Cache-Control"
    ]


def test_missing_vector_metadata_is_handled(
    document_env,
):

    env = document_env

    env["store"].records.pop(
        env["resources"]["report"]
    )

    response = env["client"].get(
        document_url(env)
    )

    assert response.status_code == 200

    assert response.json()["filename"] is None

    assert response.json()["status"] == "unavailable"


def test_vector_store_failure_is_safe(
    document_env,
):

    env = document_env

    env["store"].fail_get = True

    response = env["client"].get(
        document_url(env)
    )

    assert response.status_code == 200

    assert response.json()["status"] == "unavailable"

    assert "Private storage" not in response.text


def test_foreign_metadata_is_not_exposed(
    document_env,
):

    env = document_env

    env["store"].records[
        env["resources"]["report"]
    ]["resource_id"] = env["resources"]["private"]

    response = env["client"].get(
        document_url(env)
    )

    assert response.status_code == 200

    assert response.json()["filename"] is None

    assert response.json()["status"] == "unavailable"


def test_owner_can_delete_document(
    document_env,
):

    env = document_env

    response = env["client"].delete(
        document_url(env)
    )

    assert response.status_code == 200

    assert response.json()["status"] == "deleted"

    assert env["resources"]["report"] not in (
        env["store"].records
    )

    assert env["resources"]["other"] in (
        env["store"].records
    )


def test_admin_can_manage_document_deletion(
    document_env,
):

    env = document_env

    switch_user(env, "admin")

    response = env["client"].delete(
        document_url(env)
    )

    assert response.status_code == 200

    assert response.json()["status"] == "deleted"


@pytest.mark.parametrize(
    "actor",
    [
        "granted",
        "stranger",
    ],
)
def test_unauthorized_users_cannot_delete(
    document_env,
    actor,
):

    env = document_env

    switch_user(env, actor)

    response = env["client"].delete(
        document_url(env)
    )

    assert response.status_code == 404

    assert env["store"].delete_calls == []

    assert env["resources"]["report"] in (
        env["store"].records
    )


def test_viewer_cannot_delete_document(
    document_env,
):

    env = document_env

    switch_user(env, "viewer")

    response = env["client"].delete(
        document_url(env)
    )

    assert response.status_code == 403

    assert env["store"].delete_calls == []


def test_sql_resource_cannot_be_deleted_by_document_api(
    document_env,
):

    env = document_env

    response = env["client"].delete(
        document_url(env, "sql")
    )

    assert response.status_code == 404

    assert env["store"].delete_calls == []


def test_deleted_document_is_no_longer_readable(
    document_env,
):

    env = document_env

    deleted = env["client"].delete(
        document_url(env)
    )

    assert deleted.status_code == 200

    switch_user(env, "granted")

    response = env["client"].get(
        document_url(env)
    )

    assert response.status_code == 404


def test_vector_failure_creates_pending_cleanup(
    document_env,
):

    env = document_env

    env["store"].fail_delete = True

    response = env["client"].delete(
        document_url(env)
    )

    assert response.status_code == 202

    assert response.json()["status"] == "cleanup_pending"

    session = env["session"]

    session.expire_all()

    resource_id = env["resources"]["report"]

    assert session.get(
        DocumentCleanupJob,
        resource_id,
    ) is not None

    assert session.get(
        Resource,
        resource_id,
    ) is None

    assert resource_id in env["store"].records


def test_pending_cleanup_revokes_rag_access(
    document_env,
):

    env = document_env

    env["store"].fail_delete = True

    response = env["client"].delete(
        document_url(env)
    )

    assert response.status_code == 202

    session = env["session"]

    session.expire_all()

    for actor in [
        "owner",
        "granted",
    ]:

        allowed = (
            get_authorized_resource_identifiers(
                session,

                env["users"][actor],

                ResourceType.DOCUMENT,
            )
        )

        assert env["resources"]["report"] not in allowed


def test_pending_cleanup_can_be_retried(
    document_env,
):

    env = document_env

    env["store"].fail_delete = True

    response = env["client"].delete(
        document_url(env)
    )

    assert response.status_code == 202

    env["store"].fail_delete = False

    session = env["session"]

    session.expire_all()

    result = retry_pending_document_cleanup(
        session,
        target_collection=env["store"],
    )

    assert result == {
        "processed": 1,
        "completed": 1,
        "pending": 0,
    }

    assert env["resources"]["report"] not in (
        env["store"].records
    )

    assert session.get(
        DocumentCleanupJob,
        env["resources"]["report"],
    ) is None


def test_cleanup_does_not_delete_active_resource(
    document_env,
):

    env = document_env

    session = env["session"]

    session.add(
        DocumentCleanupJob(
            resource_id=env["resources"]["report"],
        )
    )

    session.commit()

    result = retry_pending_document_cleanup(
        session,
        target_collection=env["store"],
    )

    assert result["pending"] == 1

    assert env["store"].delete_calls == []

    assert env["resources"]["report"] in (
        env["store"].records
    )


def test_cleanup_retry_is_idempotent(
    document_env,
):

    env = document_env

    response = env["client"].delete(
        document_url(env)
    )

    assert response.status_code == 200

    result = retry_pending_document_cleanup(
        env["session"],
        target_collection=env["store"],
    )

    assert result == {
        "processed": 0,
        "completed": 0,
        "pending": 0,
    }


@pytest.mark.parametrize(
    "method,path",
    [
        ("GET", ENDPOINT),
        ("GET", ENDPOINT + "/" + str(uuid4())),
        ("DELETE", ENDPOINT + "/" + str(uuid4())),
    ],
)
def test_unauthenticated_document_operations(
    method,
    path,
):

    with TestClient(app) as client:

        response = client.request(
            method,
            path,
        )

    assert response.status_code == 401
