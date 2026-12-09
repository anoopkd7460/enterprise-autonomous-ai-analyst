import json

import numpy as np
import pandas as pd
import pytest

from app.analytics.dataset_profiler import (
    profile_dataset,
    serialize_cell,
    calculate_percentage,
)

from app.analytics.profile_loader import (
    DatasetProfileError,
    DatasetLimitExceeded,
    load_profile_dataset,
    validate_profile_filename,
    validate_profile_dimensions,
)

from app.analytics.dataset_limits import (
    MAX_PREVIEW_ROWS,
    MAX_DATASET_COLUMNS,
    MAX_PREVIEW_CELL_LENGTH,
)


def make_profile(dataframe):

    return profile_dataset(
        dataframe,
        "sample.csv",
        100,
    )


def test_dataset_summary():

    dataframe = pd.DataFrame({
        "revenue": [100, 200, 300],
        "region": ["North", "South", "East"],
    })

    result = make_profile(dataframe)

    assert result.summary.rows == 3

    assert result.summary.columns == 2

    assert result.summary.numeric_columns == 1

    assert result.summary.categorical_columns == 1


def test_numeric_mean_and_median():

    dataframe = pd.DataFrame({
        "value": [10, 20, 30],
    })

    result = make_profile(dataframe)

    summary = result.numeric_summary[0]

    assert summary.mean == 20

    assert summary.median == 20


def test_sample_standard_deviation():

    result = make_profile(
        pd.DataFrame({
            "value": [10, 20, 30],
        })
    )

    assert (
        result.numeric_summary[0]
        .standard_deviation
    ) == pytest.approx(10)


def test_numeric_quartiles():

    result = make_profile(
        pd.DataFrame({
            "value": [10, 20, 30, 40, 50],
        })
    )

    summary = result.numeric_summary[0]

    assert summary.q1 == 20

    assert summary.q3 == 40

    assert summary.minimum == 10

    assert summary.maximum == 50


def test_single_numeric_value():

    result = make_profile(
        pd.DataFrame({
            "value": [10],
        })
    )

    assert (
        result.numeric_summary[0]
        .standard_deviation
    ) is None


def test_missing_values():

    result = make_profile(
        pd.DataFrame({
            "value": [1, None, 3],
            "region": ["North", "South", None],
        })
    )

    assert result.summary.missing_values == 2

    assert (
        result.summary.missing_percentage
    ) == pytest.approx(33.33)


def test_column_missing_percentage():

    result = make_profile(
        pd.DataFrame({
            "value": [1, None, 3, None],
        })
    )

    column = result.column_profiles[0]

    assert column.missing_count == 2

    assert column.non_null_count == 2

    assert column.missing_percentage == 50


def test_duplicate_rows():

    result = make_profile(
        pd.DataFrame({
            "value": [1, 1, 2, 2],
        })
    )

    assert result.summary.duplicate_rows == 2


def test_completely_empty_columns():

    result = make_profile(
        pd.DataFrame({
            "value": [1, 2],
            "empty": [None, None],
        })
    )

    assert (
        result.summary.completely_empty_columns
    ) == 1


def test_unique_values():

    result = make_profile(
        pd.DataFrame({
            "region": [
                "North",
                "North",
                "South",
            ],
        })
    )

    assert (
        result.column_profiles[0].unique_count
    ) == 2


def test_categorical_frequency():

    result = make_profile(
        pd.DataFrame({
            "region": [
                "North",
                "North",
                "South",
                None,
            ],
        })
    )

    top = (
        result.categorical_summary[0]
        .top_values[0]
    )

    assert top.value == "North"

    assert top.count == 2

    assert top.percentage == pytest.approx(
        66.67
    )


def test_category_frequency_is_bounded():

    result = make_profile(
        pd.DataFrame({
            "category": [
                str(index)
                for index in range(20)
            ],
        })
    )

    assert len(
        result.categorical_summary[0]
        .top_values
    ) == 5


def test_boolean_column_category():

    result = make_profile(
        pd.DataFrame({
            "active": [True, False],
        })
    )

    assert (
        result.column_profiles[0].category
    ) == "boolean"


def test_datetime_column_category():

    result = make_profile(
        pd.DataFrame({
            "date": pd.to_datetime([
                "2025-01-01",
                "2025-01-02",
            ]),
        })
    )

    assert (
        result.column_profiles[0].category
    ) == "datetime"


def test_preview_row_limit():

    result = make_profile(
        pd.DataFrame({
            "value": range(
                MAX_PREVIEW_ROWS + 10
            ),
        })
    )

    assert (
        result.preview.preview_rows
    ) == MAX_PREVIEW_ROWS

    assert result.preview.truncated is True


def test_small_preview_not_truncated():

    result = make_profile(
        pd.DataFrame({
            "value": [1, 2],
        })
    )

    assert result.preview.preview_rows == 2

    assert result.preview.truncated is False


def test_preview_preserves_column_order():

    result = make_profile(
        pd.DataFrame({
            "z": [1],
            "a": [2],
        })
    )

    assert result.preview.columns == [
        "z",
        "a",
    ]

    assert result.preview.records == [
        [1, 2]
    ]


def test_missing_preview_value_is_null():

    assert serialize_cell(
        np.nan
    ) is None


def test_infinite_values_are_excluded():

    result = make_profile(
        pd.DataFrame({
            "value": [
                10.0,
                20.0,
                np.inf,
                -np.inf,
            ],
        })
    )

    summary = result.numeric_summary[0]

    assert summary.count == 2

    assert summary.mean == 15

    assert result.preview.records[2] == [
        None
    ]


def test_large_integer_is_preserved_as_text():

    assert serialize_cell(
        9_007_199_254_740_993
    ) == "9007199254740993"


def test_preview_cell_length_is_bounded():

    value = serialize_cell(
        "x" * 1000
    )

    assert len(value) == MAX_PREVIEW_CELL_LENGTH


def test_percentage_for_empty_population():

    assert calculate_percentage(
        0,
        0,
    ) == 0


def test_profile_is_strict_json_serializable():

    result = make_profile(
        pd.DataFrame({
            "value": [
                np.nan,
                np.inf,
                1.0,
            ],
        })
    )

    json.dumps(
        result.model_dump(),
        allow_nan=False,
    )


def test_rejects_empty_dataframe():

    with pytest.raises(
        DatasetProfileError
    ):

        make_profile(
            pd.DataFrame()
        )


def test_rejects_too_many_columns():

    dataframe = pd.DataFrame({
        f"column_{index}": [1]
        for index in range(
            MAX_DATASET_COLUMNS + 1
        )
    })

    with pytest.raises(
        DatasetLimitExceeded
    ):

        validate_profile_dimensions(
            dataframe
        )


@pytest.mark.parametrize(
    "filename",
    [
        "sales.csv",
        "sales.CSV",
        "sales.xlsx",
    ],
)
def test_supported_profile_filenames(
    filename,
):

    assert (
        validate_profile_filename(filename)
    ) == filename


@pytest.mark.parametrize(
    "filename",
    [
        "",
        "sales.exe",
        "sales.pdf",
        "sales.xls",
    ],
)
def test_unsupported_profile_filenames(
    filename,
):

    with pytest.raises(
        DatasetProfileError
    ):

        validate_profile_filename(
            filename
        )


def test_filename_path_is_removed():

    assert validate_profile_filename(
        "../../sales.csv"
    ) == "sales.csv"


def test_load_valid_csv(tmp_path):

    path = tmp_path / "sales.csv"

    path.write_text(
        "region,revenue\nNorth,100\nSouth,200\n",
        encoding="utf-8",
    )

    dataframe = load_profile_dataset(
        str(path)
    )

    assert dataframe.shape == (2, 2)


def test_rejects_duplicate_csv_headers(
    tmp_path,
):

    path = tmp_path / "duplicate.csv"

    path.write_text(
        "revenue,revenue\n100,200\n",
        encoding="utf-8",
    )

    with pytest.raises(
        DatasetProfileError
    ):

        load_profile_dataset(
            str(path)
        )


def test_rejects_inconsistent_csv_rows(
    tmp_path,
):

    path = tmp_path / "invalid.csv"

    path.write_text(
        "a,b\n1,2,3\n",
        encoding="utf-8",
    )

    with pytest.raises(
        DatasetProfileError
    ):

        load_profile_dataset(
            str(path)
        )


def test_loads_csv_with_empty_column(
    tmp_path,
):

    path = tmp_path / "missing.csv"

    path.write_text(
        "a,b\n1,\n2,\n",
        encoding="utf-8",
    )

    dataframe = load_profile_dataset(
        str(path)
    )

    assert dataframe["b"].isna().all()


def test_load_valid_xlsx(tmp_path):

    path = tmp_path / "sales.xlsx"

    pd.DataFrame({
        "region": ["North", "South"],
        "revenue": [100, 200],
    }).to_excel(
        path,
        index=False,
    )

    dataframe = load_profile_dataset(
        str(path)
    )

    assert dataframe.shape == (2, 2)


def test_rejects_invalid_xlsx(tmp_path):

    path = tmp_path / "invalid.xlsx"

    path.write_bytes(
        b"not an excel workbook"
    )

    with pytest.raises(
        DatasetProfileError
    ):

        load_profile_dataset(
            str(path)
        )
