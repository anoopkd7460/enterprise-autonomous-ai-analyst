"""Request-local business connections. Never place connection details in graph state."""

import os
import re
import ssl
from contextlib import contextmanager
from contextvars import ContextVar
from ipaddress import IPv4Address
from typing import Iterator, Literal, Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, SecretStr, model_validator
from sqlalchemy import create_engine, inspect
from sqlalchemy.engine import Connection, Engine, URL
from sqlalchemy.pool import NullPool

Identifier = Annotated[str, Field(pattern=r"^[a-z_][a-z0-9_]{0,62}$")]


class Source(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, hide_input_in_errors=True)
    engine: Literal["postgresql", "mysql"]
    host: IPv4Address
    port: int = Field(strict=True)
    database: Identifier
    username: Identifier
    password: SecretStr = Field(min_length=1, max_length=512, repr=False)
    tables: tuple[Identifier, ...] = Field(min_length=1, max_length=32)

    @model_validator(mode="after")
    def check_identity(self) -> Self:
        if (
            len(set(self.tables)) != len(self.tables)
            or self.database
            in {
                "mysql",
                "performance_schema",
                "information_schema",
                "sys",
                "postgres",
                os.getenv("AUTH_DB_NAME", "analyst_auth"),
            }
            or self.username in {"root", "postgres", "auth_owner"}
        ):
            raise ValueError("Invalid business source")
        return self

    @property
    def namespace(self) -> str:
        return "public" if self.engine == "postgresql" else self.database

    @property
    def allowed(self) -> frozenset[str]:
        return frozenset(f"{self.namespace}.{name}" for name in self.tables)

    @property
    def target(self) -> str:
        return f"{self.engine}:{self.host}:{self.port}:{self.database}:{self.username}"

    def check_destination(self) -> bool:
        """Only exact operator-approved IPv4 targets. No DNS or client URL options."""
        local = (
            str(self.host) == "127.0.0.1"
            and os.getenv("SOURCE_LOCAL_DEV") == "1"
            and os.getenv("APP_ENV", "development") in {"development", "test"}
        )
        ports = {"postgresql": (5432, 55433), "mysql": (3306, 53306)}
        if (
            self.target not in os.getenv("SOURCE_TARGETS", "").split(",")
            or self.port not in ports[self.engine][: 2 if local else 1]
            or (
                not local
                and (
                    not self.host.is_global
                    or self.host.is_multicast
                    or str(self.host) == "168.63.129.16"
                )
            )
        ):
            raise PermissionError("Database destination denied")
        return local


current: ContextVar[Source | None] = ContextVar("business_source", default=None)


class SourceError(RuntimeError):
    pass


def build_engine(source: Source) -> Engine:
    local = source.check_destination()
    pg = source.engine == "postgresql"
    options = {"connect_timeout": 5}
    if pg:
        options.update(
            hostaddr=str(source.host),
            sslmode="disable" if local else "verify-full",
            options="-c default_transaction_read_only=on -c statement_timeout=10000 -c lock_timeout=3000",
        )
        if not local:
            options["sslrootcert"] = os.environ["SOURCE_CA_FILE"]
    else:
        options.update(read_timeout=12, write_timeout=5, local_infile=False)
        if not local:
            options["ssl"] = ssl.create_default_context(
                cafile=os.environ["SOURCE_CA_FILE"]
            )
    url = URL.create(
        "postgresql+psycopg" if pg else "mysql+pymysql",
        host=str(source.host),
        port=source.port,
        database=source.database,
        username=source.username,
        password=source.password.get_secret_value(),
    )
    return create_engine(
        url, poolclass=NullPool, hide_parameters=True, connect_args=options
    )


@contextmanager
def connect(source: Source) -> Iterator[Connection]:
    try:
        engine = build_engine(source)
        try:
            with engine.connect() as conn:
                if source.engine == "mysql":
                    conn.exec_driver_sql("SET SESSION max_execution_time=10000")
                    conn.exec_driver_sql("SET SESSION lock_wait_timeout=3")
                    conn.exec_driver_sql("START TRANSACTION READ ONLY")
                    grants = conn.exec_driver_sql("SHOW GRANTS").scalars().all()
                    if not grants or any(
                        not re.fullmatch(
                            r"GRANT (USAGE ON \*\.\*|SELECT ON `"
                            + source.database
                            + r"`\.(\*|`[a-z_][a-z0-9_]*`)) TO .+",
                            grant,
                        )
                        or "WITH GRANT OPTION" in grant
                        for grant in grants
                    ):
                        raise SourceError()
                else:
                    conn.exec_driver_sql("SET TRANSACTION READ ONLY")
                    conn.exec_driver_sql(
                        "SET LOCAL search_path TO pg_catalog, public, pg_temp"
                    )
                    if conn.exec_driver_sql("""SELECT rolsuper OR rolcreatedb OR rolcreaterole
                        OR rolreplication OR rolbypassrls OR has_schema_privilege('public','CREATE')
                        OR EXISTS (SELECT FROM pg_class c WHERE c.relnamespace='public'::regnamespace
                        AND c.relkind IN ('r','p','v','f') AND has_table_privilege(c.oid,
                        'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES'))
                        FROM pg_roles WHERE rolname=current_user""").scalar_one():
                        raise SourceError()
                yield conn
        finally:
            engine.dispose()
    except PermissionError:
        raise
    except Exception:
        raise SourceError("Business database request failed") from None


def describe(source: Source) -> str:
    with connect(source) as conn:
        inspector = inspect(conn)
        physical = set(inspector.get_table_names(schema=source.namespace))
        if not set(source.tables) <= physical:
            raise SourceError()
        lines = []
        for name in sorted(source.tables):
            columns = inspector.get_columns(name, schema=source.namespace)
            if not columns or any(
                not re.fullmatch("[a-z_][a-z0-9_]*", c["name"]) for c in columns
            ):
                raise SourceError()
            fields = ", ".join(
                f"{c['name']} ({type(c['type']).__name__})" for c in columns
            )
            lines.append(f"Table {source.namespace}.{name}: {fields}")
        return "\n".join(lines)
