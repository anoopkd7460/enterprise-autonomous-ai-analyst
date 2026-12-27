import importlib

from scripts import setup_postgres_databases as bootstrap


def test_database_bootstrap_reads_container_environment(monkeypatch, tmp_path):
    monkeypatch.setattr(bootstrap, "ENV_PATH", tmp_path / "missing.env")

    expected = {
        "POSTGRES_PASSWORD": "admin-test-secret",
        "BUSINESS_OWNER_PASSWORD": "owner-test-secret",
        "BUSINESS_READER_PASSWORD": "reader-test-secret",
        "AUTH_OWNER_PASSWORD": "auth-test-secret",
    }
    for key, value in expected.items():
        monkeypatch.setenv(key, value)

    assert bootstrap.load_credentials() == expected


def test_database_bootstrap_file_values_take_precedence(monkeypatch, tmp_path):
    path = tmp_path / ".env.postgres"
    path.write_text(
        "POSTGRES_PASSWORD=file-admin\n"
        "BUSINESS_OWNER_PASSWORD=file-owner\n"
        "BUSINESS_READER_PASSWORD=file-reader\n"
        "AUTH_OWNER_PASSWORD=file-auth\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(bootstrap, "ENV_PATH", path)

    for key in (
        "POSTGRES_PASSWORD",
        "BUSINESS_OWNER_PASSWORD",
        "BUSINESS_READER_PASSWORD",
        "AUTH_OWNER_PASSWORD",
    ):
        monkeypatch.setenv(key, "environment-value")

    assert bootstrap.load_credentials() == {
        "POSTGRES_PASSWORD": "file-admin",
        "BUSINESS_OWNER_PASSWORD": "file-owner",
        "BUSINESS_READER_PASSWORD": "file-reader",
        "AUTH_OWNER_PASSWORD": "file-auth",
    }


def test_database_bootstrap_rejects_missing_secrets(monkeypatch, tmp_path):
    monkeypatch.setattr(bootstrap, "ENV_PATH", tmp_path / "missing.env")
    for key in (
        "POSTGRES_PASSWORD",
        "BUSINESS_OWNER_PASSWORD",
        "BUSINESS_READER_PASSWORD",
        "AUTH_OWNER_PASSWORD",
    ):
        monkeypatch.delenv(key, raising=False)

    try:
        bootstrap.load_credentials()
    except ValueError as exc:
        assert "Missing database credential variables" in str(exc)
    else:
        raise AssertionError("Missing database secrets must fail closed")
