"""Deterministic synthetic business data for isolated E2E tests."""

from datetime import date
from pathlib import Path
import sys

from sqlalchemy import create_engine, inspect, select, func
from sqlalchemy.engine import URL

from bootstrap import (
    HOST,
    PORT,
    BUSINESS_DB,
    required_secret,
    connect,
)


ROOT = Path(__file__).resolve().parents[2]

SALES_ROWS = [
    (date(2024, 10, 1), "North", "Laptop", 10, 50000),
    (date(2024, 10, 2), "South", "Laptop", 20, 100000),
    (date(2024, 11, 1), "North", "Monitor", 5, 10000),
    (date(2024, 11, 2), "South", "Monitor", 10, 20000),
    (date(2024, 12, 1), "North", "Laptop", 8, 40000),
    (date(2024, 12, 2), "South", "Laptop", 12, 60000),
    (date(2024, 12, 3), "East", "Monitor", 15, 30000),
    (date(2024, 12, 4), "West", "Monitor", 20, 40000),
]

COLUMNS = (
    "date",
    "region",
    "product",
    "units_sold",
    "revenue",
)


def seed_business() -> None:
    sys.path.insert(0, str(ROOT / "backend"))

    from scripts.migrate_sqlite_to_postgres import define_sales_table

    metadata, sales_table = define_sales_table()

    url = URL.create(
        drivername="postgresql+psycopg",
        username="business_owner",
        password=required_secret(
            "E2E_BUSINESS_OWNER_PASSWORD"
        ),
        host=HOST,
        port=PORT,
        database=BUSINESS_DB,
    )

    engine = create_engine(url)

    try:
        with engine.begin() as conn:
            identity = conn.exec_driver_sql(
                "SELECT current_database(), current_user"
            ).one()

            if tuple(identity) != (
                BUSINESS_DB,
                "business_owner",
            ):
                raise RuntimeError("Unexpected database identity")

            if inspect(conn).has_table("sales"):
                raise RuntimeError("Sales fixture already exists")

            metadata.create_all(
                conn,
                tables=[sales_table],
                checkfirst=False,
            )

            conn.execute(
                sales_table.insert(),
                [
                    dict(zip(COLUMNS, row))
                    for row in SALES_ROWS
                ],
            )

            result = conn.execute(
                select(
                    func.count(),
                    func.sum(sales_table.c.units_sold),
                    func.sum(sales_table.c.revenue),
                ).select_from(sales_table)
            ).one()

            if tuple(result) != (8, 100, 350000):
                raise RuntimeError("Unexpected fixture totals")

        print("PASS: Synthetic sales fixture created")
        print("PASS: Sales rows = 8")
        print("PASS: Total units = 100")
        print("PASS: Total revenue = 350000")

    finally:
        engine.dispose()

    with connect(
        BUSINESS_DB,
        "business_reader",
        required_secret("E2E_BUSINESS_READER_PASSWORD"),
    ) as conn:
        result = conn.execute(
            """
            SELECT region, SUM(revenue)
            FROM public.sales
            GROUP BY region
            ORDER BY region
            """
        ).fetchall()

        expected = [
            ("East", 30000),
            ("North", 100000),
            ("South", 180000),
            ("West", 40000),
        ]

        if result != expected:
            raise RuntimeError("Regional aggregation mismatch")

    print("PASS: Reader regional aggregation verified")


if __name__ == "__main__":
    seed_business()
    print("E2E BUSINESS FIXTURES VERIFIED")
