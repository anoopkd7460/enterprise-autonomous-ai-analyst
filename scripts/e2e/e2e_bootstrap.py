"""Test-only ASGI bootstrap for the isolated E2E backend."""

import os
import sys
from pathlib import Path


def require_isolated_runtime() -> None:
    expected = {
        "E2E_PROVIDER_MODE": "deterministic",
        "AUTH_DB_HOST": "127.0.0.1",
        "AUTH_DB_PORT": "55433",
        "AUTH_DB_NAME": "e2e_auth",
        "BUSINESS_DB_HOST": "127.0.0.1",
        "BUSINESS_DB_PORT": "55433",
        "BUSINESS_DB_NAME": "e2e_business",
        "BUSINESS_DB_USER": "business_reader",
        "REDIS_ENABLED": "false",
        "GROQ_API_KEY": "e2e-disabled-provider-key",
        "OPENAI_API_KEY": "e2e-disabled-provider-key",
    }

    for name, value in expected.items():
        if os.environ.get(name) != value:
            raise RuntimeError(
                f"Unsafe E2E runtime configuration: {name}"
            )

    backend = Path(__file__).resolve().parent
    workspace = backend.parent

    if (
        backend.name != "backend"
        or not workspace.name.startswith(
            "analyst-e2e-backend-"
        )
        or Path.cwd().resolve() != backend
        or not (backend / "app").is_dir()
    ):
        raise RuntimeError(
            "Bootstrap requires an isolated backend workspace."
        )

    if "app.api.main" in sys.modules:
        raise RuntimeError(
            "Application imported before provider isolation."
        )


require_isolated_runtime()


from llm_guard import BlockedProvider, UnexpectedLLMRequest
from llm_fixtures import build_provider
from langchain_stub import DeterministicChatModel

import openai
import langchain_groq


def reject_provider(*args, **kwargs):
    raise UnexpectedLLMRequest(
        "Live LLM provider construction blocked."
    )


# Replace provider constructors before importing application clients.
openai.OpenAI = reject_provider
openai.AsyncOpenAI = reject_provider
langchain_groq.ChatGroq = reject_provider


# Import the existing client modules with constructor isolation.
# The direct client constructs OpenAI at module import, so supply
# a blocked instance during that import.
openai.OpenAI = lambda *args, **kwargs: BlockedProvider()

try:
    from app.llm import client as direct_client
    from app.llm import langchain_client
finally:
    openai.OpenAI = reject_provider


provider = build_provider()

direct_client.chat = provider.chat
direct_client.client = BlockedProvider()


def get_deterministic_chat_model(*args, **kwargs):
    if args or kwargs:
        raise UnexpectedLLMRequest(
            "Unexpected model factory arguments."
        )

    # Actual analytics selections will be registered later.
    return DeterministicChatModel([])


langchain_client.get_chat_model = get_deterministic_chat_model


# Only import FastAPI after provider substitutes are installed.
from app.api.main import app


print(
    "PASS: Deterministic LLM bootstrap installed",
    flush=True,
)