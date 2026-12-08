
"""
Phase 13 - SQLite to PostgreSQL migration.

Migrates the existing sales dataset into analyst_business.

Safety:
- Reads from the verified SQLite backup.
- Uses the business_owner PostgreSQL role.
- Does not overwrite existing PostgreSQL data.
- Uses a transaction for atomic migration.
- Verifies the migrated records.
- Never prints database credentials.
"""

import sqlite3
from collections import Counter
from datetime import date
from pathlib import Path

from sqlalchemy import (
    BigInteger,
    Column,
    Date,
    Integer,
    MetaData,
    String,
    Table,
    create_engine,
    inspect,
    select,
)
from sqlalchemy.engine import URL

from scripts.setup_postgres_databases import load_credentials


SQLITE_BACKUP = Path(
    "backups/sales_before_postgresql.db"
)

TABLE_NAME = "sales"

COLUMNS = (
    "date",
    "region",
    "product",
    "units_sold",
    "revenue",
)


def get_postgres_engine():
    """Connect using the PostgreSQL business owner."""

    credentials = load_credentials()

    url = URL.create(
        drivername="postgresql+psycopg",
        username="business_owner",
        password=credentials["BUSINESS_OWNER_PASSWORD"],
        host="127.0.0.1",
        port=55432,
        database="analyst_business",
    )

    return create_engine(
        url,
        pool_pre_ping=True,
    )


def load_source_rows():
    """Read the original records from the SQLite backup."""

    if not SQLITE_BACKUP.is_file():
        raise FileNotFoundError(
            f"SQLite backup not found: {SQLITE_BACKUP}"
        )

    connection = sqlite3.connect(
        f"file:{SQLITE_BACKUP.resolve().as_posix()}?mode=ro",
        uri=True,
    )

    try:
        cursor = connection.execute(
            """
            SELECT
                date,
                region,
                product,
                units_sold,
                revenue
            FROM sales
            """
        )

        raw_rows = cursor.fetchall()

    finally:
        connection.close()

    rows = []

    for row in raw_rows:
        if any(value is None for value in row):
            raise ValueError(
                "Source contains unexpected NULL values"
            )

        rows.append(
            {
                "date": date.fromisoformat(row[0]),
                "region": str(row[1]),
                "product": str(row[2]),
                "units_sold": int(row[3]),
                "revenue": int(row[4]),
            }
        )

    if not rows:
        raise ValueError(
            "Source sales dataset is empty"
        )

    return rows


def define_sales_table():
    """Define the PostgreSQL sales table."""

    metadata = MetaData()

    table = Table(
        TABLE_NAME,
        metadata,
        Column("date", Date, nullable=False),
        Column(
            "region",
            String(100),
            nullable=False,
        ),
        Column(
            "product",
            String(100),
            nullable=False,
        ),
        Column(
            "units_sold",
            Integer,
            nullable=False,
        ),
        Column(
            "revenue",
            BigInteger,
            nullable=False,
        ),
    )

    return metadata, table


def normalize_rows(rows):
    """Convert records into comparable tuples."""

    return Counter(
        (
            row["date"],
            row["region"],
            row["product"],
            row["units_sold"],
            row["revenue"],
        )
        for row in rows
    )


def migrate():
    """Execute a verified, non-destructive migration."""

    source_rows = load_source_rows()

    print("SQLite source rows:", len(source_rows))

    source_revenue = sum(
        row["revenue"]
        for row in source_rows
    )

    print("SQLite total revenue:", source_revenue)

    engine = get_postgres_engine()

    metadata, sales_table = define_sales_table()

    try:
        # Refuse to overwrite an existing sales table.
        if inspect(engine).has_table(TABLE_NAME):
            raise RuntimeError(
                "PostgreSQL sales table already exists. "
                "Migration stopped to avoid overwriting data."
            )

        # One transaction for table creation and inserts.
        with engine.begin() as connection:

            metadata.create_all(
                connection,
                checkfirst=False,
            )

            connection.execute(
                sales_table.insert(),
                source_rows,
            )

            result = connection.execute(
                select(
                    sales_table.c.date,
                    sales_table.c.region,
                    sales_table.c.product,
                    sales_table.c.units_sold,
                    sales_table.c.revenue,
                )
            )

            destination_rows = [
                dict(row._mapping)
                for row in result
            ]

            if len(destination_rows) != len(source_rows):
                raise RuntimeError(
                    "Migration row count mismatch"
                )

            if (
                normalize_rows(destination_rows)
                != normalize_rows(source_rows)
            ):
                raise RuntimeError(
                    "Migration record content mismatch"
                )

            destination_revenue = sum(
                row["revenue"]
                for row in destination_rows
            )

            if destination_revenue != source_revenue:
                raise RuntimeError(
                    "Migration revenue mismatch"
                )

        print("PostgreSQL rows:", len(destination_rows))
        print("PostgreSQL total revenue:", destination_revenue)
        print("Record-level verification: PASS")
        print("Migration transaction: COMMITTED")

    finally:
        engine.dispose()


if __name__ == "__main__":
    migrate()
