"""
Central configuration for the application.

Configuration values are loaded from environment variables
with sensible development defaults.
"""

from pathlib import Path
import os

from dotenv import load_dotenv


load_dotenv(Path(__file__).resolve().parents[3] / ".env", override=False)

# Load local PostgreSQL credentials.
# Existing environment variables take precedence.
load_dotenv(Path(__file__).resolve().parents[3] / ".env.postgres", override=False)


class Settings:
    # LLM

    OPENAI_API_KEY: str = os.getenv(
        "GROQ_API_KEY",
        "",
    )

    LLM_MODEL: str = os.getenv(
        "LLM_MODEL",
        "openai/gpt-oss-20b",
    )

    # PostgreSQL business database

    BUSINESS_DB_HOST: str = os.getenv(
        "BUSINESS_DB_HOST",
        "127.0.0.1",
    )

    BUSINESS_DB_PORT: int = int(
        os.getenv("BUSINESS_DB_PORT", "55432")
    )

    BUSINESS_DB_NAME: str = os.getenv(
        "BUSINESS_DB_NAME",
        "analyst_business",
    )

    BUSINESS_DB_USER: str = os.getenv(
        "BUSINESS_DB_USER",
        "business_reader",
    )

    BUSINESS_DB_PASSWORD: str = os.getenv(
        "BUSINESS_READER_PASSWORD",
        "",
    )


    # Redis

    REDIS_ENABLED: bool = (
        os.getenv(
            "REDIS_ENABLED",
            "false",
        ).lower()
        == "true"
    )

    REDIS_HOST: str = os.getenv(
        "REDIS_HOST",
        "localhost",
    )

    REDIS_PORT: int = int(
        os.getenv(
            "REDIS_PORT",
            "6379",
        )
    )

    REDIS_PASSWORD: str = os.getenv(
        "REDIS_PASSWORD",
        "",
    )

    REDIS_SSL: bool = (
        os.getenv(
            "REDIS_SSL",
            "false",
        ).lower()
        == "true"
    )

    REDIS_CONNECT_TIMEOUT: float = float(
        os.getenv(
            "REDIS_CONNECT_TIMEOUT",
            "1.0",
        )
    )

    REDIS_SOCKET_TIMEOUT: float = float(
        os.getenv(
            "REDIS_SOCKET_TIMEOUT",
            "1.0",
        )
    )

    # Application

    APP_ENV: str = os.getenv(
        "APP_ENV",
        "development",
    )


settings = Settings()