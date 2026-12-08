
"""Unit tests for SQL table permission resolution."""

from types import SimpleNamespace
from unittest.mock import MagicMock

from sqlalchemy.dialects import postgresql

from app.auth.sql_access import get_authorized_sql_tables


def make_user(
    user_id="user-1",
    active=True,
):
    return SimpleNamespace(
        id=user_id,
        is_active=active,
    )


def test_inactive_user_has_no_tables():
    session = MagicMock()

    result = get_authorized_sql_tables(
        session,
        make_user(active=False),
    )

    assert result == frozenset()
    session.scalars.assert_not_called()


def test_user_without_id_has_no_tables():
    session = MagicMock()

    result = get_authorized_sql_tables(
        session,
        make_user(user_id=""),
    )

    assert result == frozenset()
    session.scalars.assert_not_called()


def test_user_without_grants_has_no_tables():
    session = MagicMock()
    session.scalars.return_value.all.return_value = []

    result = get_authorized_sql_tables(
        session,
        make_user(),
    )

    assert result == frozenset()


def test_authorized_table_keys_are_normalized():
    session = MagicMock()

    session.scalars.return_value.all.return_value = [
        "public.sales",
        "PUBLIC.SALES",
    ]

    result = get_authorized_sql_tables(
        session,
        make_user(),
    )

    assert result == frozenset({
        "public.sales",
    })


def test_query_scopes_grants_to_current_user():
    session = MagicMock()
    session.scalars.return_value.all.return_value = []

    get_authorized_sql_tables(
        session,
        make_user(user_id="analyst-123"),
    )

    statement = session.scalars.call_args.args[0]

    sql = str(
        statement.compile(
            dialect=postgresql.dialect(),
            compile_kwargs={"literal_binds": True},
        )
    )

    assert "analyst-123" in sql
    assert "resource_grants" in sql
    assert "resources" in sql
    assert "sql_table" in sql
    assert "DISTINCT" in sql.upper()
