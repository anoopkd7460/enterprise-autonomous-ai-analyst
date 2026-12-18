
import math

from datetime import date, datetime

import numpy as np
import pandas as pd

from pandas.api.types import (
    is_bool_dtype,
    is_datetime64_any_dtype,
    is_numeric_dtype,
)

from app.analytics.dataset_limits import (
    MAX_PREVIEW_ROWS,
    MAX_PREVIEW_CELL_LENGTH,
)

from app.analytics.profile_loader import (
    validate_profile_dimensions,
    validate_column_names,
)

from app.api.dataset_schemas import (
    DatasetProfileResponse,
)


MAX_CATEGORY_VALUES = 5


def calculate_percentage(
    count: int,
    total: int,
) -> float:

    if total == 0:
        return 0.0

    return round(
        count / total * 100,
        2,
    )


def finite_number(
    value,
) -> float | None:

    try:
        number = float(value)

    except (
        TypeError,
        ValueError,
        OverflowError,
    ):
        return None

    if not math.isfinite(number):
        return None

    return round(number, 6)


def get_column_category(
    series: pd.Series,
) -> str:

    if is_bool_dtype(series.dtype):
        return "boolean"

    if is_datetime64_any_dtype(
        series.dtype
    ):
        return "datetime"

    if is_numeric_dtype(series.dtype):
        return "numeric"

    return "categorical"


def truncate_text(
    value: str,
) -> str:

    if len(value) <= MAX_PREVIEW_CELL_LENGTH:
        return value

    return (
        value[:MAX_PREVIEW_CELL_LENGTH - 1]
        + "…"
    )


def serialize_cell(value):

    if value is None or pd.isna(value):
        return None

    if isinstance(value, np.generic):
        value = value.item()

    if isinstance(value, bool):
        return value

    if isinstance(value, int):

        if abs(value) > 9_007_199_254_740_991:
            return str(value)

        return value

    if isinstance(value, float):

        if not math.isfinite(value):
            return None

        return value

    if isinstance(value, (date, datetime)):
        return value.isoformat()

    return truncate_text(
        str(value)
    )


def build_column_profile(
    series: pd.Series,
    name: str,
) -> dict:

    total = len(series)

    missing_count = int(
        series.isna().sum()
    )

    return {
        "name": name,
        "dtype": str(series.dtype),
        "category": get_column_category(
            series
        ),
        "non_null_count": total - missing_count,
        "missing_count": missing_count,
        "missing_percentage": calculate_percentage(
            missing_count,
            total,
        ),
        "unique_count": int(
            series.nunique(dropna=True)
        ),
    }


def build_numeric_summary(
    series: pd.Series,
    name: str,
) -> dict:

    values = pd.to_numeric(
        series,
        errors="coerce",
    )

    values = values.replace(
        [np.inf, -np.inf],
        np.nan,
    ).dropna()

    if values.empty:

        return {
            "column": name,
            "count": 0,
        }

    return {
        "column": name,
        "count": int(values.count()),
        "mean": finite_number(
            values.mean()
        ),
        "median": finite_number(
            values.median()
        ),
        "standard_deviation": finite_number(
            values.std(ddof=1)
        ),
        "minimum": finite_number(
            values.min()
        ),
        "maximum": finite_number(
            values.max()
        ),
        "q1": finite_number(
            values.quantile(0.25)
        ),
        "q3": finite_number(
            values.quantile(0.75)
        ),
    }


def build_categorical_summary(
    series: pd.Series,
    name: str,
) -> dict:

    counts = series.value_counts(
        dropna=True
    )

    non_null_count = int(
        series.notna().sum()
    )

    top_values = []

    for value, count in counts.head(
        MAX_CATEGORY_VALUES
    ).items():

        count = int(count)

        top_values.append({
            "value": truncate_text(
                str(value)
            ),
            "count": count,
            "percentage": calculate_percentage(
                count,
                non_null_count,
            ),
        })

    return {
        "column": name,
        "unique_count": int(
            series.nunique(dropna=True)
        ),
        "top_values": top_values,
    }


def build_dataset_preview(
    dataframe: pd.DataFrame,
) -> dict:

    preview = dataframe.head(
        MAX_PREVIEW_ROWS
    )

    records = [
        [
            serialize_cell(value)
            for value in row
        ]
        for row in preview.itertuples(
            index=False,
            name=None,
        )
    ]

    return {
        "columns": [
            str(column)
            for column in dataframe.columns
        ],
        "records": records,
        "preview_rows": len(records),
        "truncated": (
            len(dataframe) >
            MAX_PREVIEW_ROWS
        ),
    }


def profile_dataset(
    dataframe: pd.DataFrame,
    filename: str,
    file_size_bytes: int,
) -> DatasetProfileResponse:

    validate_profile_dimensions(
        dataframe
    )

    validate_column_names(
        dataframe.columns
    )

    rows, columns = dataframe.shape

    column_profiles = []

    numeric_summary = []

    categorical_summary = []

    warnings = []

    empty_columns = []

    non_finite_count = 0

    for column in dataframe.columns:

        name = str(column)

        series = dataframe[column]

        profile = build_column_profile(
            series,
            name,
        )

        column_profiles.append(profile)

        if profile["missing_count"] == rows:
            empty_columns.append(name)

        category = profile["category"]

        if category == "numeric":

            numeric_summary.append(
                build_numeric_summary(
                    series,
                    name,
                )
            )

            non_finite_count += int(
                series.isin(
                    [np.inf, -np.inf]
                ).sum()
            )

        elif category in {
            "categorical",
            "boolean",
        }:

            categorical_summary.append(
                build_categorical_summary(
                    series,
                    name,
                )
            )

    missing_values = int(
        dataframe.isna().sum().sum()
    )

    duplicate_rows = int(
        dataframe.duplicated().sum()
    )

    if missing_values:

        warnings.append(
            f"Dataset contains {missing_values} missing values."
        )

    if duplicate_rows:

        warnings.append(
            f"Dataset contains {duplicate_rows} duplicate rows."
        )

    if empty_columns:

        warnings.append(
            f"{len(empty_columns)} columns are completely empty."
        )

    if non_finite_count:

        warnings.append(
            f"{non_finite_count} infinite numeric values were excluded from numeric statistics."
        )

    if rows > MAX_PREVIEW_ROWS:

        warnings.append(
            f"Preview is limited to the first {MAX_PREVIEW_ROWS} rows."
        )

    return DatasetProfileResponse(

        filename=filename,

        file_size_bytes=file_size_bytes,

        summary={
            "rows": rows,

            "columns": columns,

            "numeric_columns": len(
                numeric_summary
            ),

            "categorical_columns": len(
                categorical_summary
            ),

            "missing_values": missing_values,

            "missing_percentage": calculate_percentage(
                missing_values,
                rows * columns,
            ),

            "duplicate_rows": duplicate_rows,

            "completely_empty_columns": len(
                empty_columns
            ),
        },

        column_profiles=column_profiles,

        numeric_summary=numeric_summary,

        categorical_summary=categorical_summary,

        preview=build_dataset_preview(
            dataframe
        ),

        warnings=warnings,

    )
