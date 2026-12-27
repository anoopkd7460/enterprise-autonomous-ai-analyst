import json
import os
import subprocess
import sys
from pathlib import Path


REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
RENDERER = REPOSITORY_ROOT / "scripts" / "render-aws-secrets.py"


def write_json(path: Path, payload: dict) -> None:
    path.write_text(json.dumps(payload), encoding="utf-8")


def valid_documents():
    return (
        {
            "APP_DOMAIN": "analyst.example.com",
            "APP_ORIGIN": "https://analyst.example.com",
            "GROQ_API_KEY": "test-provider-key",
            "LLM_MODEL": "openai/gpt-oss-20b",
            "JWT_SECRET_KEY": "test-jwt-secret",
            "SOURCE_KEY": "test-fernet-key",
        },
        {"POSTGRES_PASSWORD": "admin-test-secret"},
        {
            "BUSINESS_OWNER_PASSWORD": "owner-test-secret",
            "BUSINESS_READER_PASSWORD": "reader-test-secret",
            "AUTH_OWNER_PASSWORD": "auth-test-secret",
        },
        {
            "BUSINESS_READER_PASSWORD": "reader-test-secret",
            "AUTH_OWNER_PASSWORD": "auth-test-secret",
        },
    )


def test_ssm_secret_renderer_writes_only_allowlisted_env_files(tmp_path):
    docs = valid_documents()
    files = []
    for index, document in enumerate(docs):
        path = tmp_path / f"secret-{index}.json"
        write_json(path, document)
        files.append(str(path))

    result = subprocess.run(
        [sys.executable, str(RENDERER), *files],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode == 0, result.stderr
    assert "test-provider-key" in (tmp_path / ".env").read_text()
    assert (tmp_path / ".env.pgadmin").read_text().startswith("POSTGRES_PASSWORD=")
    assert (tmp_path / ".env.postgres").exists()
    assert (tmp_path / ".env.runtime").exists()
    for name in (".env", ".env.pgadmin", ".env.postgres", ".env.runtime"):
        assert os.stat(tmp_path / name).st_mode & 0o777 == 0o600


def test_ssm_secret_renderer_rejects_origin_mismatch(tmp_path):
    docs = list(valid_documents())
    docs[0]["APP_ORIGIN"] = "http://analyst.example.com"
    files = []
    for index, document in enumerate(docs):
        path = tmp_path / f"secret-{index}.json"
        write_json(path, document)
        files.append(str(path))

    result = subprocess.run(
        [sys.executable, str(RENDERER), *files],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode != 0
    assert "APP_ORIGIN" in result.stderr


def test_ssm_secret_renderer_rejects_newline_in_secret(tmp_path):
    docs = list(valid_documents())
    docs[0]["GROQ_API_KEY"] = "key\nINJECTED=value"
    files = []
    for index, document in enumerate(docs):
        path = tmp_path / f"secret-{index}.json"
        write_json(path, document)
        files.append(str(path))

    result = subprocess.run(
        [sys.executable, str(RENDERER), *files],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode != 0
    assert "invalid value" in result.stderr
