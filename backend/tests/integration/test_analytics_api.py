import json

from io import BytesIO
from types import SimpleNamespace

import pandas as pd
import pytest

from fastapi.testclient import TestClient

from app.api.main import app
from app.auth.dependencies import get_current_user

from app.analytics.profile_loader import (
    DatasetProfileError,
)

from app.services import dataset_upload


ENDPOINT = "/api/v1/analytics/execute"

CSV_DATA = (
    b"region,revenue,profit,date\n"
    b"North,100,10,2024-01-10\n"
    b"North,200,20,2024-02-10\n"
    b"South,300,30,2024-03-10\n"
)

DEFAULT_CONFIGURATION = {
    "operation": "group_by",
    "group_column": "region",
    "metric_column": "revenue",
}


@pytest.fixture
def client():

    original_overrides = (
        app.dependency_overrides.copy()
    )

    app.dependency_overrides[
        get_current_user
    ] = lambda: SimpleNamespace(
        id="test-analyst",
        role="analyst",
        is_active=True,
    )

    try:

        with TestClient(app) as test_client:
            yield test_client

    finally:

        app.dependency_overrides.clear()

        app.dependency_overrides.update(
            original_overrides
        )


def set_user(role, active=True):

    app.dependency_overrides[
        get_current_user
    ] = lambda: SimpleNamespace(
        id="test-user",
        role=role,
        is_active=active,
    )


def submit(
    client,
    configuration=None,
    content=CSV_DATA,
    filename="sales.csv",
):

    return client.post(
        ENDPOINT,
        data={
            "configuration": json.dumps(
                DEFAULT_CONFIGURATION
                if configuration is None
                else configuration
            )
        },
        files={
            "file": (
                filename,
                content,
                "application/octet-stream",
            )
        },
    )


@pytest.mark.parametrize(
    "role",
    ["admin", "analyst"],
)
def test_authorized_group_analysis(
    client,
    role,
):

    set_user(role)

    response = submit(client)

    assert response.status_code == 200

    data = response.json()

    assert data["operation"] == "group_by"
    assert data["analyzed_rows"] == 3

    assert data["visualization"]["observations"] == [
        {
            "label": "North",
            "value": 300.0,
        },
        {
            "label": "South",
            "value": 300.0,
        },
    ]


def test_rejects_viewer(client):

    set_user("viewer")

    assert submit(client).status_code == 403


def test_rejects_inactive_user(client):

    set_user("analyst", active=False)

    assert submit(client).status_code == 403


def test_requires_authentication(client):

    app.dependency_overrides.pop(
        get_current_user,
        None,
    )

    response = submit(client)

    assert response.status_code == 401


def test_invalid_configuration(client):

    response = submit(
        client,
        configuration={
            "operation": "execute_python"
        },
    )

    assert response.status_code == 422


def test_malformed_configuration_json(client):

    response = client.post(
        ENDPOINT,
        data={
            "configuration": "{invalid-json"
        },
        files={
            "file": (
                "sales.csv",
                CSV_DATA,
                "text/csv",
            )
        },
    )

    assert response.status_code == 422


def test_rejects_unexpected_configuration_fields(client):

    response = submit(
        client,
        configuration={
            **DEFAULT_CONFIGURATION,
            "role": "admin",
        },
    )

    assert response.status_code == 422


def test_rejects_unsupported_file(client):

    response = submit(
        client,
        filename="sales.exe",
    )

    assert response.status_code == 400


def test_rejects_empty_file(client):

    response = submit(
        client,
        content=b"",
    )

    assert response.status_code == 400


def test_rejects_malformed_csv(client):

    response = submit(
        client,
        content=b"region,revenue\nNorth,100,extra\n",
    )

    assert response.status_code == 400


def test_rejects_oversized_upload(
    client,
    monkeypatch,
):

    monkeypatch.setattr(
        dataset_upload,
        "MAX_DATASET_BYTES",
        32,
    )

    response = submit(client)

    assert response.status_code == 413


def test_rejects_unknown_metric(client):

    response = submit(
        client,
        configuration={
            "operation": "statistics",
            "metric_column": "unknown",
        },
    )

    assert response.status_code == 400


def test_statistics_response(client):

    response = submit(
        client,
        configuration={
            "operation": "statistics",
            "metric_column": "revenue",
        },
    )

    assert response.status_code == 200

    data = response.json()

    assert data["statistics"]["mean"] == 200
    assert data["statistics"]["count"] == 3
    assert data["visualization"] is None


def test_trend_response(client):

    response = submit(
        client,
        configuration={
            "operation": "trend",
            "period_column": "date",
            "metric_column": "revenue",
        },
    )

    assert response.status_code == 200

    assert response.json()[
        "visualization"
    ]["kind"] == "line"


def test_top_n_response(client):

    response = submit(
        client,
        configuration={
            **DEFAULT_CONFIGURATION,
            "operation": "top_n",
            "top_n": 1,
        },
    )

    assert response.status_code == 200

    assert len(
        response.json()[
            "visualization"
        ]["observations"]
    ) == 1


def test_correlation_response(client):

    response = submit(
        client,
        configuration={
            "operation": "correlation"
        },
    )

    assert response.status_code == 200

    matrix = response.json()["correlation"]

    assert matrix["columns"] == [
        "revenue", "profit"
    ]

    assert matrix["values"][0][1] == pytest.approx(
        1.0
    )


def test_excel_dataset(client):

    dataframe = pd.DataFrame({
        "region": ["North", "South"],
        "revenue": [100, 200],
    })

    workbook = BytesIO()

    dataframe.to_excel(
        workbook,
        index=False,
        engine="openpyxl",
    )

    response = submit(
        client,
        filename="sales.xlsx",
        content=workbook.getvalue(),
    )

    assert response.status_code == 200
    assert response.json()["analyzed_rows"] == 2


def test_prevents_caching(client):

    response = submit(client)

    assert response.status_code == 200

    assert "no-store" in response.headers[
        "Cache-Control"
    ]


def test_temporary_file_cleanup_after_success(
    client,
    monkeypatch,
):

    paths = []

    original = dataset_upload.load_profile_dataset

    def capture(path):

        from pathlib import Path

        paths.append(Path(path))

        return original(path)

    monkeypatch.setattr(
        dataset_upload,
        "load_profile_dataset",
        capture,
    )

    assert submit(client).status_code == 200

    assert len(paths) == 1

    assert not paths[0].exists()


def test_temporary_file_cleanup_after_failure(
    client,
    monkeypatch,
):

    paths = []

    def fail(path):

        from pathlib import Path

        paths.append(Path(path))

        raise DatasetProfileError(
            "Invalid dataset."
        )

    monkeypatch.setattr(
        dataset_upload,
        "load_profile_dataset",
        fail,
    )

    assert submit(client).status_code == 400

    assert len(paths) == 1

    assert not paths[0].exists()


def test_does_not_expose_internal_errors(
    client,
    monkeypatch,
):

    def fail(path):

        raise RuntimeError(
            "Private server diagnostic"
        )

    monkeypatch.setattr(
        dataset_upload,
        "load_profile_dataset",
        fail,
    )

    response = submit(client)

    assert response.status_code == 500

    assert "Private server diagnostic" not in response.text
