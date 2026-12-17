"""Private Vedaro SQL planning boundary.

No direct provider calls or Vedaro database credentials.
"""

import os
import secrets
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, Depends
from pydantic import BaseModel, ConfigDict, Field

from app.agents.sql_agent import SQL_SYSTEM_PROMPT, _clean_sql
from app.security.sql_policy import validate_sql_query, SQLPolicyError


def authorize_service(
    authorization: str | None = Header(default=None),
):
    token = os.getenv("VEDARO_ANALYST_SERVICE_TOKEN", "")

    if len(token) < 32:
        raise HTTPException(503, "Private analyst unavailable")

    if not secrets.compare_digest(
        (authorization or "").encode(),
        ("Bearer " + token).encode(),
    ):
        raise HTTPException(401, "Unauthorized")


router = APIRouter(
    prefix="/private/vedaro",
    dependencies=[Depends(authorize_service)],
)


class Context(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tenant_id: UUID
    actor_id: UUID
    branch_id: UUID
    operation_id: UUID


class PlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    context: Context
    question: str = Field(min_length=1, max_length=2000)
    module: Literal["sales", "inventory", "finance"]


QUERIES = {
    "sales": "SELECT SUM(value) AS total FROM public.sales",
    "inventory": "SELECT COUNT(*) AS total FROM public.inventory",
    "finance": "SELECT SUM(value) AS total FROM public.finance",
}


@router.post("/plan")
def plan(payload: PlanRequest):
    query = QUERIES[payload.module]

    return {
        "context": payload.context.model_dump(mode="json"),
        "prompt": (
            SQL_SYSTEM_PROMPT
            + "\nFor this restricted integration, return exactly "
            + "the following SQL if it answers the question. "
            + "Otherwise return UNSUPPORTED.\n"
            + query
            + "\nQuestion:\n"
            + payload.question
        ),
    }


class ValidationRequest(PlanRequest):
    generated_sql: str = Field(min_length=1, max_length=20000)


@router.post("/validate")
def validate(payload: ValidationRequest):
    sql = _clean_sql(payload.generated_sql)

    if sql.upper() == "UNSUPPORTED":
        raise HTTPException(422, "Unsupported question")

    try:
        validate_sql_query(
            sql,
            {f"public.{payload.module}"},
        )
    except SQLPolicyError:
        raise HTTPException(422, "SQL rejected") from None

    if sql.rstrip(";").strip() != QUERIES[payload.module]:
        raise HTTPException(422, "Query outside approved scope")

    return {
        "context": payload.context.model_dump(mode="json"),
        "sql": QUERIES[payload.module],
    }