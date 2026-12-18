"""Provision disposable PostgreSQL databases for E2E testing."""

import os

import psycopg
from psycopg import sql


HOST = "127.0.0.1"
PORT = 55433
ADMIN = "e2e_admin"

AUTH_DB = "e2e_auth"
BUSINESS_DB = "e2e_business"


def required_secret(name: str) -> str:
    value = os.environ.get(name, "")

    if len(value) < 32:
        raise RuntimeError(f"Missing or invalid E2E credential: {name}")

    return value


def connect(database: str, username: str, password: str):
    return psycopg.connect(
        host=HOST,
        port=PORT,
        dbname=database,
        user=username,
        password=password,
        connect_timeout=5,
        autocommit=True,
    )


def provision_databases() -> None:
    passwords = {
        "auth_owner": required_secret("E2E_AUTH_PASSWORD"),
        "business_owner": required_secret("E2E_BUSINESS_OWNER_PASSWORD"),
        "business_reader": required_secret("E2E_BUSINESS_READER_PASSWORD"),
    }

    admin_password = required_secret("E2E_POSTGRES_PASSWORD")

    with connect("postgres", ADMIN, admin_password) as conn:
        with conn.cursor() as cursor:

            cursor.execute("SELECT current_user, current_database()")

            if cursor.fetchone() != (ADMIN, "postgres"):
                raise RuntimeError("Unexpected PostgreSQL identity")

            cursor.execute(
                """
                SELECT datname
                FROM pg_database
                WHERE datname IN (
                    'analyst_auth',
                    'analyst_business',
                    'e2e_auth',
                    'e2e_business'
                )
                """
            )

            if cursor.fetchall():
                raise RuntimeError("Expected a fresh E2E database instance")

            for role, password in passwords.items():
                cursor.execute(
                    sql.SQL(
                        "CREATE ROLE {} LOGIN PASSWORD {} "
                        "NOSUPERUSER NOCREATEDB NOCREATEROLE "
                        "NOREPLICATION NOBYPASSRLS"
                    ).format(
                        sql.Identifier(role),
                        sql.Literal(password),
                    )
                )

            for database, owner in (
                (AUTH_DB, "auth_owner"),
                (BUSINESS_DB, "business_owner"),
            ):
                cursor.execute(
                    sql.SQL(
                        "CREATE DATABASE {} OWNER {}"
                    ).format(
                        sql.Identifier(database),
                        sql.Identifier(owner),
                    )
                )

                cursor.execute(
                    sql.SQL(
                        "REVOKE ALL ON DATABASE {} FROM PUBLIC"
                    ).format(sql.Identifier(database))
                )

            cursor.execute(
                "GRANT CONNECT ON DATABASE e2e_business "
                "TO business_reader"
            )

            cursor.execute(
                "ALTER ROLE business_reader "
                "SET default_transaction_read_only = on"
            )

    with connect(
        BUSINESS_DB,
        "business_owner",
        passwords["business_owner"],
    ) as conn:
        with conn.cursor() as cursor:

            cursor.execute(
                "REVOKE ALL ON SCHEMA public FROM PUBLIC"
            )

            cursor.execute(
                "GRANT USAGE ON SCHEMA public TO business_reader"
            )

            cursor.execute(
                """
                CREATE TABLE public.e2e_permission_probe (
                    id INTEGER PRIMARY KEY,
                    amount NUMERIC(12, 2) NOT NULL
                )
                """
            )

            cursor.execute(
                """
                INSERT INTO public.e2e_permission_probe
                VALUES (1, 100.00)
                """
            )

            cursor.execute(
                "GRANT SELECT ON ALL TABLES IN SCHEMA public "
                "TO business_reader"
            )

            cursor.execute(
                "ALTER DEFAULT PRIVILEGES IN SCHEMA public "
                "GRANT SELECT ON TABLES TO business_reader"
            )

    print("PASS: E2E databases and restricted roles provisioned")


def verify_permissions() -> None:
    reader_password = required_secret(
        "E2E_BUSINESS_READER_PASSWORD"
    )

    with connect(
        BUSINESS_DB,
        "business_reader",
        reader_password,
    ) as conn:
        with conn.cursor() as cursor:

            cursor.execute(
                "SELECT COUNT(*) FROM public.e2e_permission_probe"
            )

            if cursor.fetchone()[0] != 1:
                raise RuntimeError("Reader SELECT verification failed")

            print("PASS: Business reader can execute SELECT")

            cursor.execute("SHOW transaction_read_only")

            if cursor.fetchone()[0] != "on":
                raise RuntimeError("Read-only default is missing")

            print("PASS: Read-only transaction default enabled")

            # Disable the session default deliberately to verify
            # that PostgreSQL grants independently block writes.
            cursor.execute(
                "SET default_transaction_read_only = off"
            )

            forbidden = (
                "INSERT INTO public.e2e_permission_probe VALUES (2, 200)",
                "UPDATE public.e2e_permission_probe SET amount = 0",
                "DELETE FROM public.e2e_permission_probe",
                "DROP TABLE public.e2e_permission_probe",
                "CREATE TABLE public.e2e_forbidden (id INTEGER)",
                "CREATE TEMP TABLE e2e_forbidden (id INTEGER)",
            )

            for statement in forbidden:
                try:
                    cursor.execute(statement)
                except psycopg.errors.InsufficientPrivilege:
                    print(
                        "PASS: Forbidden operation rejected:",
                        statement.split()[0],
                    )
                else:
                    raise RuntimeError(
                        "Business reader has excessive privileges"
                    )

    try:
        with connect(
            AUTH_DB,
            "business_reader",
            reader_password,
        ):
            pass
    except psycopg.OperationalError as exc:
        if not (
            exc.sqlstate == "42501"
            or (
                exc.sqlstate is None
                and 'permission denied for database "e2e_auth"'
                in str(exc)
            )
        ):
            raise
        print("PASS: Business reader cannot access auth database")
    else:
        raise RuntimeError("Authentication database isolation failed")

    auth_password = required_secret("E2E_AUTH_PASSWORD")

    with connect(AUTH_DB, "auth_owner", auth_password) as conn:
        with conn.cursor() as cursor:
            cursor.execute("SELECT current_user")

            if cursor.fetchone()[0] != "auth_owner":
                raise RuntimeError("Unexpected authentication role")

            print("PASS: Authentication owner connectivity")

    try:
        with connect(BUSINESS_DB, "auth_owner", auth_password):
            pass
    except psycopg.OperationalError as exc:
        if not (
            exc.sqlstate == "42501"
            or (
                exc.sqlstate is None
                and 'permission denied for database "e2e_business"'
                in str(exc)
            )
        ):
            raise
        print("PASS: Authentication owner cannot access business database")
    else:
        raise RuntimeError("Business database isolation failed")

    with connect(
        BUSINESS_DB,
        "business_owner",
        required_secret("E2E_BUSINESS_OWNER_PASSWORD"),
    ) as conn:
        conn.execute("DROP TABLE public.e2e_permission_probe")

    print("PASS: Temporary permission probe removed")


if __name__ == "__main__":
    provision_databases()
    verify_permissions()
    print("E2E DATABASE PROVISIONING PASSED")
