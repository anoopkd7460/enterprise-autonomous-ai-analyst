from uuid import UUID
import pytest
from cryptography.fernet import Fernet
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.main import app
from app.api import source_routes as routes
from app.auth.auth_db import AuthBase, get_auth_session
from app.auth.dependencies import get_current_user
from app.auth.models import User
from app.auth.resource_models import BusinessSource, ResourceGrant
from app.database.sources import Source, current, SourceError
from app.security.sql_policy import SQLPolicyError, validate_sql_query

CONFIG = dict(
    engine="mysql",
    host="127.0.0.1",
    port=53306,
    database="fixture",
    username="reader",
    password="synthetic-only",
    tables=["sales"],
)


@pytest.mark.parametrize(
    "host,port",
    [
        ("169.254.169.254", 3306),
        ("10.0.0.1", 3306),
        ("127.0.0.1", 80),
        ("224.0.0.1", 3306),
        ("0.0.0.0", 3306),
        ("168.63.129.16", 3306),
    ],
)
def test_forbidden_destination(host, port, monkeypatch):
    source = Source.model_validate({**CONFIG, "host": host, "port": port})
    monkeypatch.setenv("SOURCE_TARGETS", source.target)
    monkeypatch.setenv("SOURCE_LOCAL_DEV", "1")
    with pytest.raises(PermissionError):
        source.check_destination()


@pytest.mark.parametrize(
    "query",
    [
        "DELETE FROM sales",
        "DROP TABLE sales",
        "SELECT * FROM sales; SELECT 1",
        "SELECT SLEEP(9) FROM sales",
        "SELECT LOAD_FILE('x') FROM sales",
        "SELECT * FROM sales INTO OUTFILE 'a'",
        "SELECT * FROM sales /*!50000 FOR UPDATE */",
        "SELECT * FROM other.sales",
        "SELECT * FROM SALES",
        "SELECT @x:=units FROM sales",
        "SELECT * FROM sales FOR UPDATE",
        "SELECT * FROM payroll",
        "SELECT GET_LOCK('x', 1) FROM sales",
    ],
)
def test_mysql_denies(query):
    with pytest.raises(SQLPolicyError):
        validate_sql_query(
            query, {"fixture.sales"}, dialect="mysql", namespace="fixture"
        )


def test_source_lifecycle(monkeypatch):
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    AuthBase.metadata.create_all(engine)
    monkeypatch.setenv("SOURCE_KEY", Fernet.generate_key().decode())
    monkeypatch.setenv("SOURCE_TARGETS", Source(**CONFIG).target)
    monkeypatch.setenv("SOURCE_LOCAL_DEV", "1")
    with Session(engine, expire_on_commit=False) as db, TestClient(app) as client:

        def account(role, name):
            u = User(
                email=name + "@example.invalid",
                role=role,
                is_active=True,
                password_hash="fixture",
            )
            db.add(u)
            return u

        admin = account("admin", "owner")
        other = account("admin", "other")
        analyst = account("analyst", "reader")
        viewer = account("viewer", "viewer")
        db.commit()
        actor = admin
        monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: actor)
        monkeypatch.setitem(app.dependency_overrides, get_auth_session, lambda: db)
        path = "/api/v1/sources"
        body = {"name": "West", "config": CONFIG}

        def fail(config):
            raise SourceError(CONFIG["password"])

        monkeypatch.setattr(routes, "describe", fail)
        failed = client.post(path + "/test", json=body)
        assert failed.status_code == 422 and CONFIG["password"] not in failed.text
        invalid = client.post(
            path, json={**body, "config": {**CONFIG, "url": "invalid"}}
        )
        assert invalid.status_code == 422 and CONFIG["password"] not in invalid.text
        monkeypatch.setattr(routes, "describe", lambda config: "sales")
        assert client.post(path, json=body).json() == {"ok": True}
        row = client.get(path).json()[0]
        assert set(row) == {"id", "name", "owned"}
        key = row["id"]
        record = db.get(BusinessSource, key)
        assert CONFIG["password"] not in record.encrypted
        actor = other
        assert client.get(path).json() == []
        assert client.delete(path + "/" + key).status_code == 403
        actor = viewer
        assert client.get(path).status_code == 403
        actor = analyst
        assert client.post(path, json=body).status_code == 403
        with pytest.raises(HTTPException):
            with routes.selected(db, actor, UUID(key), frozenset()):
                pytest.fail()
        db.add(ResourceGrant(resource_id=key, user_id=actor.id))
        db.commit()
        assert client.get(path).json() == [{**row, "owned": False}]
        with routes.selected(
            db, actor, UUID(key), frozenset({"public.sales"})
        ) as allowed:
            assert allowed == {"fixture.sales"} and current.get() is not None
        assert current.get() is None
        actor = admin
        assert (
            client.put(
                path + "/" + key,
                json={**body, "config": {**CONFIG, "tables": ["other"]}},
            ).status_code
            == 409
        )
        assert (
            client.put(
                path + "/" + key,
                json={**body, "config": {**CONFIG, "password": "changed"}},
            ).status_code
            == 200
        )
        db.refresh(record)
        assert routes.unseal(record).password.get_secret_value() == "changed"
        assert client.delete(path + "/" + key).status_code == 200
        assert client.get(path).json() == []
        db.refresh(record)
        assert not record.encrypted
