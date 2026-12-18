"""Apply the additive source migration to the auth database only."""

from app.auth.auth_db import auth_engine
from app.auth.resource_models import BusinessSource

if __name__ == "__main__":
    with auth_engine.begin() as conn:
        conn.exec_driver_sql("SET LOCAL lock_timeout='5s'")
        conn.exec_driver_sql(
            "ALTER TABLE resources DROP CONSTRAINT IF EXISTS ck_resource_type"
        )
        conn.exec_driver_sql("""ALTER TABLE resources ADD CONSTRAINT ck_resource_type
            CHECK (resource_type IN ('sql_table','document','dataset','source'))""")
        BusinessSource.__table__.create(conn, checkfirst=True)
