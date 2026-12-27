
"""
Phase 13 - Initialize resource authorization tables.

Creates only the new Task 5 tables.
Does not drop or recreate existing users.
"""

from sqlalchemy import inspect

from app.auth.auth_db import AuthBase, auth_engine
from app.auth.resource_models import (
    Resource,
    ResourceGrant,
)


def initialize_resource_tables():
    """Create resource authorization tables if missing."""

    AuthBase.metadata.create_all(
        bind=auth_engine,
        tables=[
            Resource.__table__,
            ResourceGrant.__table__,
        ],
        checkfirst=True,
    )

    tables = set(
        inspect(auth_engine).get_table_names()
    )

    required = {
        "users",
        "resources",
        "resource_grants",
    }

    if not required.issubset(tables):
        raise RuntimeError(
            "Resource table initialization incomplete"
        )

    print("Resource authorization tables initialized.")
    print("Required tables verified.")


if __name__ == "__main__":
    initialize_resource_tables()
