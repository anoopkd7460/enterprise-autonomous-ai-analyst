
"""
PostgreSQL database initialization.

Creates:
- analyst_business
- analyst_auth
- business_owner
- business_reader
- auth_owner

Credentials are loaded from .env.postgres locally or injected by the container runtime.

Does not modify the existing SQLite database.
"""

from pathlib import Path
import os

import psycopg
from psycopg import sql


ENV_PATH = Path(__file__).resolve().parents[2] / ".env.postgres"

HOST = os.getenv("POSTGRES_HOST", "127.0.0.1")
PORT = int(os.getenv("POSTGRES_PORT", "55432"))

ADMIN_USER = "analyst_admin"

BUSINESS_DB = "analyst_business"
AUTH_DB = "analyst_auth"


def load_credentials() -> dict[str, str]:
    """Read local secrets without displaying them."""

    credentials = {}

    # Local development reads the private file. Container deployments inject
    # the same values through Compose env_file and need not mount secret files.
    if ENV_PATH.is_file():
        for line in ENV_PATH.read_text(encoding="utf-8-sig").splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            key, separator, value = line.partition("=")
            if separator:
                credentials[key.strip()] = value.strip()

    for name in (
        "POSTGRES_PASSWORD",
        "BUSINESS_OWNER_PASSWORD",
        "BUSINESS_READER_PASSWORD",
        "AUTH_OWNER_PASSWORD",
    ):
        credentials.setdefault(name, os.getenv(name, ""))

    required = [
        "POSTGRES_PASSWORD",
        "BUSINESS_OWNER_PASSWORD",
        "BUSINESS_READER_PASSWORD",
        "AUTH_OWNER_PASSWORD",
    ]

    missing = [
        name
        for name in required
        if not credentials.get(name)
    ]

    if missing:
        raise ValueError(
            "Missing database credential variables: "
            + ", ".join(missing)
        )

    return credentials


def create_role(
    connection,
    role_name: str,
    password: str,
):
    """Create a non-superuser login role."""

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT 1 FROM pg_roles WHERE rolname = %s",
            (role_name,),
        )

        if cursor.fetchone():
            print(f"Role already exists: {role_name}")
            return

        statement = sql.SQL(
            "CREATE ROLE {} WITH LOGIN PASSWORD {} "
            "NOSUPERUSER NOCREATEDB NOCREATEROLE"
        ).format(
            sql.Identifier(role_name),
            sql.Literal(password),
        )

        cursor.execute(statement)

        print(f"Role created: {role_name}")


def create_database(
    connection,
    database_name: str,
    owner_name: str,
):
    """Create a database owned by its service role."""

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s",
            (database_name,),
        )

        if cursor.fetchone():
            print(
                f"Database already exists: {database_name}"
            )
            return

        cursor.execute(
            sql.SQL(
                "CREATE DATABASE {} OWNER {}"
            ).format(
                sql.Identifier(database_name),
                sql.Identifier(owner_name),
            )
        )

        print(f"Database created: {database_name}")


def configure_connections(connection):
    """Configure database connection and temporary table privileges."""

    with connection.cursor() as cursor:

        for database in (BUSINESS_DB, AUTH_DB):
            cursor.execute(
                sql.SQL(
                    "REVOKE CONNECT ON DATABASE {} "
                    "FROM PUBLIC"
                ).format(sql.Identifier(database))
            )

        cursor.execute(
            sql.SQL(
                "REVOKE TEMPORARY ON DATABASE {} "
                "FROM PUBLIC"
            ).format(sql.Identifier(BUSINESS_DB))
        )

        cursor.execute(
            sql.SQL(
                "REVOKE TEMPORARY ON DATABASE {} "
                "FROM business_reader"
            ).format(sql.Identifier(BUSINESS_DB))
        )

        cursor.execute(
            sql.SQL(
                "GRANT CONNECT ON DATABASE {} "
                "TO business_owner, business_reader"
            ).format(sql.Identifier(BUSINESS_DB))
        )

        cursor.execute(
            sql.SQL(
                "GRANT CONNECT ON DATABASE {} "
                "TO auth_owner"
            ).format(sql.Identifier(AUTH_DB))
        )

    print("Database security permissions configured")


def main():
    credentials = load_credentials()

    with psycopg.connect(
        host=HOST,
        port=PORT,
        dbname="postgres",
        user=ADMIN_USER,
        password=credentials["POSTGRES_PASSWORD"],
        autocommit=True,
        connect_timeout=10,
    ) as connection:

        create_role(
            connection,
            "business_owner",
            credentials["BUSINESS_OWNER_PASSWORD"],
        )

        create_role(
            connection,
            "business_reader",
            credentials["BUSINESS_READER_PASSWORD"],
        )

        create_role(
            connection,
            "auth_owner",
            credentials["AUTH_OWNER_PASSWORD"],
        )

        create_database(
            connection,
            BUSINESS_DB,
            "business_owner",
        )

        create_database(
            connection,
            AUTH_DB,
            "auth_owner",
        )

        configure_connections(connection)

    print("\nPostgreSQL database setup completed")


if __name__ == "__main__":
    main()
