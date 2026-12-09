from io import BytesIO

import pandas as pd
import pytest

from fastapi.testclient import TestClient

from app.api.main import app

from app.auth.dependencies import (
    get_current_user,
)

from app.auth.models import User

from app.analytics.dataset_limits import (
    MAX_DATASET_BYTES,
    MAX_PREVIEW_ROWS,
)


ENDPOINT = "/api/v1/datasets/profile"

CSV_DATA = (
    b"region,revenue\n"
    b"North,100\n"
    b"South,200\n"
)


def upload_csv(
    client,
    content=CSV_DATA,
    filename="sales.csv",
):

    return client.post(
        ENDPOINT,
        files={
            "file": (
                filename,
                content,
                "text/csv",
            )
        },
    )


def test_profiles_valid_csv(
    authenticated_client,
):

    response = upload_csv(
        authenticated_client
    )

    assert response.status_code == 200

    data = response.json()

    assert data["filename"] == "sales.csv"

    assert data["summary"]["rows"] == 2

    assert data["summary"]["columns"] == 2


def test_returns_numeric_statistics(
    authenticated_client,
):

    response = upload_csv(
        authenticated_client
    )

    assert response.status_code == 200

    numeric = response.json()[
        "numeric_summary"
    ][0]

    assert numeric["column"] == "revenue"

    assert numeric["mean"] == 150


def test_returns_dataset_preview(
    authenticated_client,
):

    response = upload_csv(
        authenticated_client
    )

    assert response.status_code == 200

    preview = response.json()["preview"]

    assert preview["columns"] == [
        "region",
        "revenue",
    ]

    assert preview["records"] == [
        ["North", 100],
        ["South", 200],
    ]


def test_returns_data_quality_warnings(
    authenticated_client,
):

    response = upload_csv(
        authenticated_client,
        b"a,b\n1,\n1,\n",
    )

    assert response.status_code == 200

    data = response.json()

    assert data["summary"]["missing_values"] == 2

    assert data["summary"]["duplicate_rows"] == 1

    assert data["warnings"]


def test_rejects_empty_upload(
    authenticated_client,
):

    response = upload_csv(
        authenticated_client,
        b"",
    )

    assert response.status_code == 400


def test_rejects_unsupported_file(
    authenticated_client,
):

    response = upload_csv(
        authenticated_client,
        b"invalid",
        "sample.exe",
    )

    assert response.status_code == 400


def test_rejects_oversized_upload(
    authenticated_client,
):

    response = upload_csv(
        authenticated_client,
        b"x" * (
            MAX_DATASET_BYTES + 1
        ),
    )

    assert response.status_code == 413


def test_rejects_duplicate_headers(
    authenticated_client,
):

    response = upload_csv(
        authenticated_client,
        b"a,a\n1,2\n",
    )

    assert response.status_code == 400


def test_rejects_missing_attachment(
    authenticated_client,
):

    response = authenticated_client.post(
        ENDPOINT
    )

    assert response.status_code == 422


def test_profiles_valid_excel(
    authenticated_client,
):

    buffer = BytesIO()

    pd.DataFrame({
        "region": ["North", "South"],
        "revenue": [100, 200],
    }).to_excel(
        buffer,
        index=False,
    )

    response = authenticated_client.post(
        ENDPOINT,
        files={
            "file": (
                "sales.xlsx",
                buffer.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )

    assert response.status_code == 200

    assert response.json()[
        "summary"
    ]["rows"] == 2


def test_disables_profile_caching(
    authenticated_client,
):

    response = upload_csv(
        authenticated_client
    )

    assert response.status_code == 200

    assert "no-store" in response.headers[
        "Cache-Control"
    ]


def test_preview_is_bounded(
    authenticated_client,
):

    content = (
        "value\n"
        + "\n".join(
            str(index)
            for index in range(100)
        )
    ).encode()

    response = upload_csv(
        authenticated_client,
        content,
    )

    assert response.status_code == 200

    preview = response.json()["preview"]

    assert preview[
        "preview_rows"
    ] == MAX_PREVIEW_ROWS

    assert preview["truncated"] is True


def test_unauthenticated_request_is_rejected():

    with TestClient(app) as client:

        response = upload_csv(client)

    assert response.status_code == 401


@pytest.mark.parametrize(
    "role,expected_status",
    [
        ("admin", 200),
        ("analyst", 200),
        ("viewer", 403),
    ],
)
def test_dataset_profile_role_permissions(
    monkeypatch,
    role,
    expected_status,
):

    user = User(
        id="00000000-0000-4000-8000-000000000010",
        email=f"{role}@example.invalid",
        password_hash="test-only",
        role=role,
        is_active=True,
    )

    monkeypatch.setitem(
        app.dependency_overrides,
        get_current_user,
        lambda: user,
    )

    with TestClient(app) as client:

        response = upload_csv(client)

    assert (
        response.status_code
        == expected_status
    )


def test_inactive_account_is_rejected(
    monkeypatch,
):

    user = User(
        id="00000000-0000-4000-8000-000000000011",
        email="inactive@example.invalid",
        password_hash="test-only",
        role="admin",
        is_active=False,
    )

    monkeypatch.setitem(
        app.dependency_overrides,
        get_current_user,
        lambda: user,
    )

    with TestClient(app) as client:

        response = upload_csv(client)

    assert response.status_code == 403


def test_does_not_expose_internal_errors(
    authenticated_client,
    monkeypatch,
):

    def failing_profiler(*args, **kwargs):

        raise RuntimeError(
            "private backend diagnostic information"
        )

    monkeypatch.setattr(
        "app.api.dataset_routes.profile_dataset",
        failing_profiler,
    )

    response = upload_csv(
        authenticated_client
    )

    assert response.status_code == 500

    assert (
        "private backend diagnostic"
        not in response.text
    )


def test_temporary_upload_is_removed(
    authenticated_client,
    monkeypatch,
):

    from pathlib import Path

    from app.api import dataset_routes

    original_loader = (
        dataset_routes.load_profile_dataset
    )

    observed_paths = []

    def tracking_loader(path):

        observed_paths.append(
            Path(path)
        )

        return original_loader(path)

    monkeypatch.setattr(
        dataset_routes,
        "load_profile_dataset",
        tracking_loader,
    )

    response = upload_csv(
        authenticated_client
    )

    assert response.status_code == 200

    assert len(observed_paths) == 1

    assert not observed_paths[0].exists()
