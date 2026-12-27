from pathlib import Path

import yaml


REPOSITORY_ROOT = Path(__file__).resolve().parents[2]


def test_aws_compose_keeps_database_admin_secrets_out_of_api():
    compose = yaml.safe_load((REPOSITORY_ROOT / "compose.aws.yml").read_text(encoding="utf-8"))
    services = compose["services"]

    assert services["postgres"]["env_file"] == [".env.pgadmin"]
    assert set(services["database-init"]["env_file"]) == {
        ".env.pgadmin",
        ".env.postgres",
    }
    assert set(services["api"]["env_file"]) == {
        ".env",
        ".env.runtime",
    }
    assert ".env.postgres" not in services["api"]["env_file"]
    assert ".env.pgadmin" not in services["api"]["env_file"]
    assert ".env.runtime" in services["application-init"]["env_file"]


def test_aws_compose_publishes_only_https_proxy_ports():
    compose = yaml.safe_load((REPOSITORY_ROOT / "compose.aws.yml").read_text(encoding="utf-8"))
    services = compose["services"]

    assert services["frontend"]["ports"] == ["127.0.0.1:8080:3000"]
    assert "ports" not in services["postgres"]
    assert "ports" not in services["api"]
    assert services["frontend"]["ports"] == ["127.0.0.1:8080:3000"]


def test_api_has_egress_and_private_database_connectivity():
    compose = yaml.safe_load((REPOSITORY_ROOT / "compose.aws.yml").read_text(encoding="utf-8"))
    networks = compose["services"]["api"]["networks"]

    assert "private" in networks
    assert "egress" in networks
    assert compose["networks"]["private"]["internal"] is True
