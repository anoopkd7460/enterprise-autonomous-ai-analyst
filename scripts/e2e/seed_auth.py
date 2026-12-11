"""Initialize disposable authentication fixtures."""

import inspect as python_inspect
import os
from pathlib import Path
import shutil
import sys
import tempfile

from sqlalchemy import inspect, select, text

from bootstrap import HOST, PORT, AUTH_DB, required_secret


ROOT = Path(__file__).resolve().parents[2]

ACCOUNTS = (
    ("admin@example.com", "admin", True),
    ("analyst@example.com", "analyst", True),
    ("viewer@example.com", "viewer", True),
    ("inactive@example.com", "viewer", False),
)


def seed_auth() -> None:
    password = required_secret("E2E_USER_PASSWORD")

    with tempfile.TemporaryDirectory(
        prefix="analyst-e2e-auth-"
    ) as directory:

        workspace = Path(directory)
        backend = workspace / "backend"

        shutil.copytree(
            ROOT / "backend" / "app",
            backend / "app",
            ignore=shutil.ignore_patterns(
                "__pycache__",
                "*.pyc",
                ".env*",
            ),
        )

        os.environ.update({
            "AUTH_DB_HOST": HOST,
            "AUTH_DB_PORT": str(PORT),
            "AUTH_DB_NAME": AUTH_DB,
            "AUTH_OWNER_PASSWORD": required_secret(
                "E2E_AUTH_PASSWORD"
            ),
        })

        sys.path.insert(0, str(backend))
        os.chdir(backend)

        from app.auth.auth_db import (
            AuthSessionLocal,
            auth_engine,
            init_auth_db,
        )
        from app.auth import resource_models
        from app.auth.models import User
        from app.auth.user_service import create_user

        from app.auth.resource_models import ResourceType
        from app.auth.resource_service import (
            register_resource,
            grant_resource_access,
            has_resource_access,
            revoke_resource_access,
        )
        from bootstrap import connect, BUSINESS_DB

        try:
            with auth_engine.connect() as conn:
                identity = conn.execute(
                    text(
                        "SELECT current_database(), current_user"
                    )
                ).one()

                if tuple(identity) != (AUTH_DB, "auth_owner"):
                    raise RuntimeError(
                        "Unexpected authentication database"
                    )

            init_auth_db()

            required_tables = {
                "users",
                "resources",
                "resource_grants",
                "document_cleanup_jobs",
            }

            actual_tables = set(
                inspect(auth_engine).get_table_names()
            )

            if not required_tables.issubset(actual_tables):
                raise RuntimeError(
                    "Authentication schema incomplete"
                )

            print("PASS: Authentication tables initialized")

            parameters = python_inspect.signature(
                create_user
            ).parameters

            with AuthSessionLocal() as session:
                if session.scalars(select(User)).first():
                    raise RuntimeError(
                        "Expected an empty authentication database"
                    )

                for email, role, active in ACCOUNTS:
                    kwargs = {
                        "email": email,
                        "password": password,
                        "role": role,
                    }

                    if "session" in parameters:
                        kwargs["session"] = session
                    elif "db" in parameters:
                        kwargs["db"] = session
                    else:
                        raise RuntimeError(
                            "Unsupported user service signature"
                        )

                    user = create_user(**kwargs)

                    if not active:
                        user.is_active = False

                    session.commit()

                    print(
                        f"PASS: Created {role} fixture "
                        f"(active={active})"
                    )

            with AuthSessionLocal() as session:
                users = session.scalars(
                    select(User)
                ).all()

                actual = {
                    (user.email, user.role, user.is_active)
                    for user in users
                }

                if actual != set(ACCOUNTS):
                    raise RuntimeError(
                        "Authentication fixture mismatch"
                    )

                if any(
                    not user.password_hash
                    or user.password_hash == password
                    for user in users
                ):
                    raise RuntimeError(
                        "Password storage verification failed"
                    )

                print("PASS: All four account states verified")
                print("PASS: No plaintext passwords stored")


            with connect(
                BUSINESS_DB,
                "business_reader",
                required_secret("E2E_BUSINESS_READER_PASSWORD"),
            ) as conn:
                count = conn.execute(
                    "SELECT COUNT(*) FROM public.sales"
                ).fetchone()[0]

                if count != 8:
                    raise RuntimeError("Sales fixture unavailable")

            with AuthSessionLocal() as session:
                users = {
                    user.email: user
                    for user in session.scalars(select(User)).all()
                }

                admin = users["admin@example.com"]
                analyst = users["analyst@example.com"]
                viewer = users["viewer@example.com"]
                inactive = users["inactive@example.com"]

                resource = register_resource(
                    session,
                    admin,
                    ResourceType.SQL_TABLE,
                    "public.sales",
                )

                print("PASS: Sales resource registered")

                if not has_resource_access(
                    session, admin, resource.id
                ):
                    raise RuntimeError("Owner access failed")

                print("PASS: Resource owner access verified")

                for user in (analyst, viewer, inactive):
                    if has_resource_access(
                        session, user, resource.id
                    ):
                        raise RuntimeError(
                            "Unexpected resource access"
                        )

                print("PASS: Ungranted resource access denied")

                grant_resource_access(
                    session,
                    admin,
                    resource.id,
                    analyst.id,
                )

                if not has_resource_access(
                    session, analyst, resource.id
                ):
                    raise RuntimeError("Analyst grant failed")

                print("PASS: Analyst access grant verified")

                grant_resource_access(
                    session,
                    admin,
                    resource.id,
                    viewer.id,
                )

                if not has_resource_access(
                    session, viewer, resource.id
                ):
                    raise RuntimeError("Viewer grant failed")

                print("PASS: Viewer access grant verified")

                revoke_resource_access(
                    session,
                    admin,
                    resource.id,
                    viewer.id,
                )

                if has_resource_access(
                    session, viewer, resource.id
                ):
                    raise RuntimeError("Viewer revocation failed")

                print("PASS: Viewer access revocation verified")

                try:
                    grant_resource_access(
                        session,
                        admin,
                        resource.id,
                        inactive.id,
                    )
                except ValueError:
                    print("PASS: Inactive user grant rejected")
                else:
                    raise RuntimeError(
                        "Inactive user received a grant"
                    )

                expected_access = {
                    "admin@example.com": True,
                    "analyst@example.com": True,
                    "viewer@example.com": False,
                    "inactive@example.com": False,
                }

                for email, expected in expected_access.items():
                    actual = has_resource_access(
                        session, users[email], resource.id
                    )

                    if actual != expected:
                        raise RuntimeError(
                            "Final resource policy mismatch"
                        )

                print("PASS: Final resource access policy verified")

        finally:
            auth_engine.dispose()
            os.chdir(ROOT)


if __name__ == "__main__":
    seed_auth()
    print("E2E AUTHENTICATION FIXTURES VERIFIED")
