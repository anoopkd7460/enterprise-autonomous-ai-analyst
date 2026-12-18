"""Tests for request-local dataset isolation."""

from pathlib import Path
from unittest.mock import MagicMock

import pandas as pd
import pytest

from app.api import routes


@pytest.fixture
def analysis_mock(monkeypatch):
    analysis = MagicMock(
        return_value={
            "final_answer": "Dataset analysis completed"
        }
    )

    monkeypatch.setattr(
        routes,
        "analyze_with_details",
        analysis,
    )

    return analysis


def upload(
    client,
    content,
    filename="sales.csv",
):
    return client.post(
        "/api/v1/analyze",
        data={
            "question": "Analyze the uploaded dataset"
        },
        files={
            "file": (
                filename,
                content,
                "text/csv",
            )
        },
    )


def test_dataset_byte_limit(
    authenticated_client,
    analysis_mock,
    monkeypatch,
):
    monkeypatch.setattr(
        routes,
        "MAX_DATASET_BYTES",
        8,
    )

    loader = MagicMock()

    monkeypatch.setattr(
        routes,
        "load_dataset",
        loader,
    )

    response = upload(
        authenticated_client,
        b"product,revenue\nA,100\n",
    )

    assert response.status_code == 413

    loader.assert_not_called()
    analysis_mock.assert_not_called()


def test_empty_dataset_upload_is_rejected(
    authenticated_client,
    analysis_mock,
    monkeypatch,
):
    loader = MagicMock()

    monkeypatch.setattr(
        routes,
        "load_dataset",
        loader,
    )

    response = upload(
        authenticated_client,
        b"",
    )

    assert response.status_code == 400

    loader.assert_not_called()
    analysis_mock.assert_not_called()


@pytest.mark.parametrize(
    "limit_name,limit,rows,columns",
    [
        ("MAX_DATASET_ROWS", 2, 3, 1),
        ("MAX_DATASET_COLUMNS", 2, 1, 3),
        ("MAX_DATASET_CELLS", 5, 3, 2),
    ],
)
def test_dataset_dimension_limits(
    authenticated_client,
    analysis_mock,
    monkeypatch,
    limit_name,
    limit,
    rows,
    columns,
):
    monkeypatch.setattr(
        routes,
        limit_name,
        limit,
    )

    dataframe = pd.DataFrame(
        [
            [1] * columns
            for _ in range(rows)
        ]
    )

    loader = MagicMock(
        return_value=dataframe
    )

    monkeypatch.setattr(
        routes,
        "load_dataset",
        loader,
    )

    response = upload(
        authenticated_client,
        b"synthetic,data\n1,2\n",
    )

    assert response.status_code == 413

    analysis_mock.assert_not_called()

    temporary_path = loader.call_args.args[0]

    assert not Path(
        temporary_path
    ).exists()


def test_dataset_without_records_is_rejected(
    authenticated_client,
    analysis_mock,
    monkeypatch,
):
    loader = MagicMock(
        return_value=pd.DataFrame(
            columns=["revenue"]
        )
    )

    monkeypatch.setattr(
        routes,
        "load_dataset",
        loader,
    )

    response = upload(
        authenticated_client,
        b"revenue\n",
    )

    assert response.status_code == 400

    analysis_mock.assert_not_called()


def test_parsing_failure_cleans_temporary_file(
    authenticated_client,
    analysis_mock,
    monkeypatch,
):
    loader = MagicMock(
        side_effect=ValueError(
            "Confidential parser details"
        )
    )

    monkeypatch.setattr(
        routes,
        "load_dataset",
        loader,
    )

    response = upload(
        authenticated_client,
        b"invalid dataset",
    )

    assert response.status_code == 400

    assert (
        "Confidential parser details"
        not in response.text
    )

    temporary_path = loader.call_args.args[0]

    assert not Path(
        temporary_path
    ).exists()

    analysis_mock.assert_not_called()


def test_successful_analysis_cleans_temporary_file(
    authenticated_client,
    analysis_mock,
    monkeypatch,
):
    original_loader = routes.load_dataset
    paths = []

    def tracked_loader(path):
        paths.append(path)

        assert Path(path).is_file()

        return original_loader(path)

    monkeypatch.setattr(
        routes,
        "load_dataset",
        tracked_loader,
    )

    response = upload(
        authenticated_client,
        b"product,revenue\nALPHA,100\n",
    )

    assert response.status_code == 200

    assert len(paths) == 1

    assert not Path(paths[0]).exists()

    dataframe = (
        analysis_mock.call_args.kwargs["dataframe"]
    )

    assert dataframe.iloc[0]["product"] == "ALPHA"


def test_same_filename_requests_remain_isolated(
    authenticated_client,
    analysis_mock,
    monkeypatch,
):
    original_loader = routes.load_dataset
    paths = []

    def tracked_loader(path):
        paths.append(path)
        return original_loader(path)

    monkeypatch.setattr(
        routes,
        "load_dataset",
        tracked_loader,
    )

    first = upload(
        authenticated_client,
        b"product,revenue\nALPHA_PRIVATE,100\n",
    )

    second = upload(
        authenticated_client,
        b"product,revenue\nBETA_PRIVATE,200\n",
    )

    assert first.status_code == 200
    assert second.status_code == 200

    calls = analysis_mock.call_args_list

    assert len(calls) == 2

    first_dataframe = (
        calls[0].kwargs["dataframe"]
    )

    second_dataframe = (
        calls[1].kwargs["dataframe"]
    )

    assert first_dataframe is not second_dataframe

    assert (
        first_dataframe.iloc[0]["product"]
        == "ALPHA_PRIVATE"
    )

    assert (
        second_dataframe.iloc[0]["product"]
        == "BETA_PRIVATE"
    )

    assert paths[0] != paths[1]

    assert all(
        not Path(path).exists()
        for path in paths
    )


def test_request_without_upload_has_no_previous_dataset(
    authenticated_client,
    analysis_mock,
):
    first = upload(
        authenticated_client,
        b"product,revenue\nALPHA_PRIVATE,100\n",
    )

    assert first.status_code == 200

    second = authenticated_client.post(
        "/api/v1/analyze",
        data={
            "question": "Show total sales"
        },
    )

    assert second.status_code == 200

    assert (
        analysis_mock.call_args.kwargs["dataframe"]
        is None
    )
