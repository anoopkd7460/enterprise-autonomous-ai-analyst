
"""Phase 13 - Resource model structure tests."""

from app.auth.resource_models import (
    Resource,
    ResourceGrant,
    ResourceType,
)


def test_resource_types():
    assert ResourceType.SQL_TABLE.value == "sql_table"
    assert ResourceType.DOCUMENT.value == "document"
    assert ResourceType.DATASET.value == "dataset"


def test_resource_table_name():
    assert Resource.__tablename__ == "resources"


def test_grant_table_name():
    assert ResourceGrant.__tablename__ == "resource_grants"


def test_resource_owner_is_required():
    assert Resource.__table__.c.owner_id.nullable is False


def test_resource_identity_is_required():
    assert Resource.__table__.c.resource_key.nullable is False
    assert Resource.__table__.c.resource_type.nullable is False


def test_grant_identifiers_are_required():
    assert ResourceGrant.__table__.c.resource_id.nullable is False
    assert ResourceGrant.__table__.c.user_id.nullable is False
