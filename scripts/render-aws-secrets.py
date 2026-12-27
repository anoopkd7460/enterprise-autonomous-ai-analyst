#!/usr/bin/env python3
"""Render allow-listed AWS SSM SecureString JSON documents as Docker env files."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any


def load_document(path: str) -> dict[str, Any]:
    with Path(path).open("r", encoding="utf-8") as handle:
        value = json.load(handle)
    if not isinstance(value, dict):
        raise ValueError(f"{path} must contain a JSON object")
    return value


def write_env(path: str, values: dict[str, Any], required: set[str]) -> None:
    missing = sorted(key for key in required if not values.get(key))
    if missing:
        raise ValueError(f"{path}: missing required keys: {', '.join(missing)}")

    lines: list[str] = []
    for key in sorted(required):
        value = values[key]
        if not isinstance(value, (str, int, float)):
            raise ValueError(f"{path}: {key} must be a string or number")
        text = str(value)
        if not text or "\n" in text or "\r" in text or "\x00" in text:
            raise ValueError(f"{path}: {key} contains an invalid value")
        # Docker env_file parses the first '=' as the key/value separator.
        lines.append(f"{key}={text}")

    target = Path(path)
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")
    os.chmod(target, 0o600)


def main() -> None:
    if len(sys.argv) != 5:
        raise SystemExit(
            "Usage: render-aws-secrets.py app.json pgadmin.json postgres.json runtime.json"
        )

    app, pgadmin, postgres, runtime = map(load_document, sys.argv[1:])
    write_env(
        ".env",
        app,
        {"APP_PUBLIC_IP", "APP_ORIGIN", "GROQ_API_KEY", "LLM_MODEL", "JWT_SECRET_KEY", "SOURCE_KEY"},
    )
    import ipaddress
    try:
        public_ip = ipaddress.ip_address(app["APP_PUBLIC_IP"])
    except ValueError as exc:
        raise ValueError("APP_PUBLIC_IP must be a valid IP address") from exc
    if not public_ip.is_global:
        raise ValueError("APP_PUBLIC_IP must be globally routable")
    if app["APP_ORIGIN"] != f"https://{public_ip.compressed}":
        raise ValueError("APP_ORIGIN must exactly equal https://APP_PUBLIC_IP")
    write_env(".env.pgadmin", pgadmin, {"POSTGRES_PASSWORD"})
    write_env(
        ".env.postgres",
        postgres,
        {"BUSINESS_OWNER_PASSWORD", "BUSINESS_READER_PASSWORD", "AUTH_OWNER_PASSWORD"},
    )
    write_env(
        ".env.runtime",
        runtime,
        {"AUTH_OWNER_PASSWORD", "BUSINESS_READER_PASSWORD"},
    )


if __name__ == "__main__":
    main()
