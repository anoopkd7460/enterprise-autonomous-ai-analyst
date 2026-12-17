"""Dedicated private Analyst application for Vedaro."""

from fastapi import FastAPI
from app.api.vedaro_private import router
from app.api.vedaro_rag import router as rag_router

app = FastAPI(
    title="Vedaro Private Analyst",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

app.include_router(router)
app.include_router(rag_router)
