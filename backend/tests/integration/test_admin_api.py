from uuid import uuid4

import pytest

from fastapi.testclient import TestClient

from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.main import app

from app.auth.auth_db import (
    AuthBase,
    get_auth_session,
)

from app.auth.dependencies import get_current_user
from app.auth.models import User
from app.auth.password import verify_password

from app.auth.resource_models import (
    Resource,
    ResourceGrant,
)

from app.auth.resource_service import has_resource_access


BASE = "/api/v1/admin"

ADMIN_ID = "00000000-0000-4000-8000-000000000001"
ANALYST_ID = "00000000-0000-4000-8000-000000000002"
VIEWER_ID = "00000000-0000-4000-8000-000000000003"
RESOURCE_ID = "00000000-0000-4000-8000-000000000004"


@pytest.fixture
def environment():

    engine = create_engine(
        "sqlite://",
        connect_args={
            "check_same_thread": False,
        },
        poolclass=StaticPool,
    )

    AuthBase.metadata.create_all(engine)

    factory = sessionmaker(
        bind=engine,
        expire_on_commit=False,
    )

    with factory() as session:

        session.add_all([
            User(
                id=ADMIN_ID,
                email="admin@example.invalid",
                password_hash="test-only-hash",
                role="admin",
                is_active=True,
            ),
            User(
                id=ANALYST_ID,
                email="analyst@example.invalid",
                password_hash="test-only-hash",
                role="analyst",
                is_active=True,
            ),
            User(
                id=VIEWER_ID,
                email="viewer@example.invalid",
                password_hash="test-only-hash",
                role="viewer",
                is_active=True,
            ),
        ])

        session.flush()

        session.add(
            Resource(
                id=RESOURCE_ID,
                resource_type="sql_table",
                resource_key="public.sales",
                owner_id=ANALYST_ID,
            )
        )

        session.commit()

    actor = {"id": ADMIN_ID}

    def override_session():

        with factory() as session:
            yield session

    def override_user():

        with factory() as session:
            return session.get(
                User,
                actor["id"],
            )

    previous = app.dependency_overrides.copy()

    app.dependency_overrides[
        get_auth_session
    ] = override_session

    app.dependency_overrides[
        get_current_user
    ] = override_user

    try:

        with TestClient(app) as client:

            yield client, factory, actor

    finally:

        app.dependency_overrides.clear()

        app.dependency_overrides.update(
            previous
        )

        engine.dispose()


def test_list_users(environment):

    client, _, _ = environment

    response = client.get(f"{BASE}/users")

    assert response.status_code == 200

    data = response.json()

    assert len(data["users"]) == 3

    assert data["has_more"] is False

    assert "no-store" in response.headers[
        "Cache-Control"
    ]

    for user in data["users"]:

        assert "password_hash" not in user
        assert "password" not in user


def test_user_pagination(environment):

    client, _, _ = environment

    response = client.get(
        f"{BASE}/users",
        params={"limit": 1},
    )

    assert response.status_code == 200

    data = response.json()

    assert len(data["users"]) == 1
    assert data["has_more"] is True


@pytest.mark.parametrize(
    "user_id",
    [ANALYST_ID, VIEWER_ID],
)
def test_non_admin_access_denied(
    environment,
    user_id,
):

    client, _, actor = environment

    actor["id"] = user_id

    requests = [
        (
            "GET",
            f"{BASE}/users",
            None,
        ),
        (
            "POST",
            f"{BASE}/users",
            {
                "email": "new@example.invalid",
                "password": "ExamplePassword123!",
            },
        ),
        (
            "PATCH",
            f"{BASE}/users/{VIEWER_ID}",
            {"role": "admin"},
        ),
        (
            "GET",
            f"{BASE}/resources",
            None,
        ),
        (
            "GET",
            f"{BASE}/resources/{RESOURCE_ID}/grants",
            None,
        ),
        (
            "PUT",
            f"{BASE}/resources/{RESOURCE_ID}/grants/{VIEWER_ID}",
            None,
        ),
        (
            "DELETE",
            f"{BASE}/resources/{RESOURCE_ID}/grants/{VIEWER_ID}",
            None,
        ),
    ]

    for method, path, payload in requests:

        kwargs = (
            {"json": payload}
            if payload is not None
            else {}
        )

        response = client.request(
            method,
            path,
            **kwargs,
        )

        assert response.status_code == 403


def test_requires_authentication(environment):

    client, _, _ = environment

    app.dependency_overrides.pop(
        get_current_user,
        None,
    )

    response = client.get(
        f"{BASE}/users"
    )

    assert response.status_code == 401


def test_create_user_with_hashed_password(environment):

    client, factory, _ = environment

    password = "ExamplePassword123!"

    response = client.post(
        f"{BASE}/users",
        json={
            "email": "New.Analyst@example.invalid",
            "password": password,
            "role": "analyst",
        },
    )

    assert response.status_code == 201

    data = response.json()

    assert data["email"] == "new.analyst@example.invalid"
    assert data["role"] == "analyst"
    assert data["is_active"] is True

    assert password not in response.text

    assert "password_hash" not in data

    with factory() as session:

        user = session.get(
            User,
            data["id"],
        )

        assert user.password_hash != password

        assert verify_password(
            password,
            user.password_hash,
        )


def test_duplicate_email_rejected(environment):

    client, _, _ = environment

    response = client.post(
        f"{BASE}/users",
        json={
            "email": "ANALYST@example.invalid",
            "password": "ExamplePassword123!",
        },
    )

    assert response.status_code == 409


@pytest.mark.parametrize(
    "payload",
    [
        {
            "email": "invalid",
            "password": "ExamplePassword123!",
        },
        {
            "email": "new@example.invalid",
            "password": "short",
        },
        {
            "email": "new@example.invalid",
            "password": "ExamplePassword123!",
            "role": "superadmin",
        },
        {
            "email": "new@example.invalid",
            "password": "ExamplePassword123!",
            "password_hash": "injected",
        },
    ],
)
def test_invalid_user_creation(
    environment,
    payload,
):

    client, _, _ = environment

    response = client.post(
        f"{BASE}/users",
        json=payload,
    )

    assert response.status_code == 422


def test_role_update(environment):

    client, factory, _ = environment

    response = client.patch(
        f"{BASE}/users/{VIEWER_ID}",
        json={"role": "analyst"},
    )

    assert response.status_code == 200

    assert response.json()["role"] == "analyst"

    with factory() as session:

        assert session.get(
            User,
            VIEWER_ID,
        ).role == "analyst"


def test_activate_and_deactivate_user(environment):

    client, factory, _ = environment

    for active in [False, True]:

        response = client.patch(
            f"{BASE}/users/{VIEWER_ID}",
            json={"is_active": active},
        )

        assert response.status_code == 200

        assert response.json()["is_active"] is active

        with factory() as session:

            assert session.get(
                User,
                VIEWER_ID,
            ).is_active is active


@pytest.mark.parametrize(
    "payload",
    [
        {"role": "viewer"},
        {"is_active": False},
    ],
)
def test_prevents_self_lockout(
    environment,
    payload,
):

    client, factory, _ = environment

    response = client.patch(
        f"{BASE}/users/{ADMIN_ID}",
        json=payload,
    )

    assert response.status_code == 409

    with factory() as session:

        admin = session.get(
            User,
            ADMIN_ID,
        )

        assert admin.role == "admin"
        assert admin.is_active is True


def test_inactive_admin_denied(environment):

    client, factory, _ = environment

    with factory() as session:

        user = session.get(
            User,
            ADMIN_ID,
        )

        user.is_active = False

        session.commit()

    response = client.get(
        f"{BASE}/users"
    )

    assert response.status_code == 403


def test_unknown_user_update(environment):

    client, _, _ = environment

    response = client.patch(
        f"{BASE}/users/{uuid4()}",
        json={"role": "analyst"},
    )

    assert response.status_code == 404


def test_invalid_account_update(environment):

    client, _, _ = environment

    for payload in [
        {},
        {"role": "invalid"},
        {"is_active": "false"},
        {"password_hash": "injected"},
    ]:

        response = client.patch(
            f"{BASE}/users/{VIEWER_ID}",
            json=payload,
        )

        assert response.status_code == 422


def test_resource_listing_does_not_grant_read_access(
    environment,
):

    client, factory, _ = environment

    response = client.get(
        f"{BASE}/resources"
    )

    assert response.status_code == 200

    resource = response.json()["resources"][0]

    assert resource["id"] == RESOURCE_ID

    assert resource["owner_id"] == ANALYST_ID

    assert resource["name"] == "public.sales"

    assert resource["grant_count"] == 0

    with factory() as session:

        admin = session.get(
            User,
            ADMIN_ID,
        )

        assert not has_resource_access(
            session,
            admin,
            RESOURCE_ID,
        )


def test_grant_and_revoke_resource_access(environment):

    client, factory, _ = environment

    endpoint = (
        f"{BASE}/resources/{RESOURCE_ID}"
        f"/grants/{VIEWER_ID}"
    )

    for _ in range(2):

        response = client.put(endpoint)

        assert response.status_code == 200

        assert response.json()["user_id"] == VIEWER_ID

    with factory() as session:

        viewer = session.get(
            User,
            VIEWER_ID,
        )

        grants = session.scalars(
            select(ResourceGrant)
        ).all()

        assert len(grants) == 1

        assert has_resource_access(
            session,
            viewer,
            RESOURCE_ID,
        )

    response = client.get(
        f"{BASE}/resources/{RESOURCE_ID}/grants"
    )

    assert response.status_code == 200

    assert len(response.json()["grants"]) == 1

    response = client.get(
        f"{BASE}/resources"
    )

    assert response.json()[
        "resources"
    ][0]["grant_count"] == 1

    response = client.delete(endpoint)

    assert response.status_code == 200
    assert response.json()["revoked"] is True

    response = client.delete(endpoint)

    assert response.status_code == 200
    assert response.json()["revoked"] is False

    with factory() as session:

        viewer = session.get(
            User,
            VIEWER_ID,
        )

        assert not has_resource_access(
            session,
            viewer,
            RESOURCE_ID,
        )


def test_rejects_grant_to_resource_owner(environment):

    client, _, _ = environment

    response = client.put(
        f"{BASE}/resources/{RESOURCE_ID}/grants/{ANALYST_ID}"
    )

    assert response.status_code == 409


def test_rejects_grant_to_inactive_user(environment):

    client, factory, _ = environment

    with factory() as session:

        viewer = session.get(
            User,
            VIEWER_ID,
        )

        viewer.is_active = False

        session.commit()

    response = client.put(
        f"{BASE}/resources/{RESOURCE_ID}/grants/{VIEWER_ID}"
    )

    assert response.status_code == 409


def test_unknown_resource(environment):

    client, _, _ = environment

    resource_id = str(uuid4())

    response = client.get(
        f"{BASE}/resources/{resource_id}/grants"
    )

    assert response.status_code == 404

    response = client.put(
        f"{BASE}/resources/{resource_id}/grants/{VIEWER_ID}"
    )

    assert response.status_code == 404


def test_invalid_pagination(environment):

    client, _, _ = environment

    assert client.get(
        f"{BASE}/users",
        params={"limit": 51},
    ).status_code == 422

    assert client.get(
        f"{BASE}/resources",
        params={"offset": -1},
    ).status_code == 422


def test_invalid_password_not_exposed(environment):

    client, _, _ = environment

    password = "Secret7!"

    response = client.post(
        f"{BASE}/users",
        json={
            "email": "new@example.invalid",
            "password": password,
        },
    )

    assert response.status_code == 422
    assert password not in response.text
    assert "no-store" in response.headers["Cache-Control"]
