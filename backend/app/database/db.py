"""PostgreSQL business database and connection management."""
import os
import pandas as pd
from sqlalchemy import create_engine, inspect

from app.core.config import settings
from app.utils.logger import get_logger
from sqlalchemy.engine import URL

logger = get_logger(__name__)

os.makedirs("data/sample", exist_ok=True)

# Build the PostgreSQL connection safely.
# URL.create() handles special characters in passwords.

if not settings.BUSINESS_DB_PASSWORD:
    raise RuntimeError(
        "BUSINESS_READER_PASSWORD is not configured"
    )

database_url = URL.create(
    drivername="postgresql+psycopg",
    username=settings.BUSINESS_DB_USER,
    password=settings.BUSINESS_DB_PASSWORD,
    host=settings.BUSINESS_DB_HOST,
    port=settings.BUSINESS_DB_PORT,
    database=settings.BUSINESS_DB_NAME,
)

engine = create_engine(
    database_url,
    pool_pre_ping=True,
    connect_args={"connect_timeout": 5},
    pool_timeout=10,
    pool_recycle=1800,
    pool_size=5,
    max_overflow=5,
)



def seed_sample_data():
    """
    Verify that the PostgreSQL business database
    has already been provisioned.

    Data migration is performed separately using
    the business_owner credentials.
    """
    inspector = inspect(engine)
    if "sales" in inspector.get_table_names():
        logger.info("Sample data already present, skipping seed.")
        return
    raise RuntimeError(
        "PostgreSQL sales table is missing. "
        "Run the approved business-data migration "
        "using the business_owner role."
    )

def get_schema_description(
    allowed_tables=None,
) -> str:
    """Expose only authorized business schema information."""

    from app.security.sql_execution import (
        get_authorized_schema,
    )

    return get_authorized_schema(
        allowed_tables
    )


def run_sql(
    query: str,
    allowed_tables=None,
) -> pd.DataFrame:
    """Execute SQL through the authorized execution layer."""

    from app.security.sql_execution import (
        execute_authorized_sql,
    )

    return execute_authorized_sql(
        query,
        allowed_tables,
    )
