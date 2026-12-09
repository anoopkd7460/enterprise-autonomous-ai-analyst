
import csv

from pathlib import Path
from zipfile import ZipFile, BadZipFile

import pandas as pd

from app.analytics.dataset_limits import (
    MAX_DATASET_BYTES,
    MAX_DATASET_ROWS,
    MAX_DATASET_COLUMNS,
    MAX_DATASET_CELLS,
    MAX_COLUMN_NAME_LENGTH,
    MAX_EXCEL_UNCOMPRESSED_BYTES,
    MAX_EXCEL_ARCHIVE_ENTRIES,
    PROFILE_SUPPORTED_EXTENSIONS,
)


class DatasetProfileError(ValueError):
    pass


class DatasetLimitExceeded(DatasetProfileError):
    pass


def validate_profile_filename(
    filename: str,
) -> str:

    if not isinstance(filename, str):
        raise DatasetProfileError(
            "Invalid dataset filename."
        )

    filename = (
        filename.replace("\\", "/")
        .split("/")[-1]
        .strip()
    )

    if not filename or len(filename) > 255:
        raise DatasetProfileError(
            "Invalid dataset filename."
        )

    if any(
        ord(character) < 32
        for character in filename
    ):
        raise DatasetProfileError(
            "Invalid dataset filename."
        )

    extension = Path(filename).suffix.lower()

    if extension not in PROFILE_SUPPORTED_EXTENSIONS:
        raise DatasetProfileError(
            "Only CSV and XLSX datasets are supported."
        )

    return filename


def validate_excel_archive(
    path: Path,
) -> None:

    try:
        with ZipFile(path) as archive:

            entries = archive.infolist()

            if len(entries) > MAX_EXCEL_ARCHIVE_ENTRIES:
                raise DatasetLimitExceeded(
                    "Excel archive contains too many entries."
                )

            total_size = sum(
                entry.file_size
                for entry in entries
            )

            if total_size > MAX_EXCEL_UNCOMPRESSED_BYTES:
                raise DatasetLimitExceeded(
                    "Excel archive exceeds the expanded size limit."
                )

    except BadZipFile as exc:
        raise DatasetProfileError(
            "Invalid Excel workbook."
        ) from exc


def validate_column_names(
    columns,
) -> list[str]:

    names = [
        str(column).strip()
        for column in columns
    ]

    if not names:
        raise DatasetProfileError(
            "Dataset contains no columns."
        )

    if len(names) > MAX_DATASET_COLUMNS:
        raise DatasetLimitExceeded(
            "Dataset exceeds the column limit."
        )

    if any(
        not name or
        len(name) > MAX_COLUMN_NAME_LENGTH
        for name in names
    ):
        raise DatasetProfileError(
            "Dataset contains invalid column names."
        )

    if len(names) != len(set(names)):
        raise DatasetProfileError(
            "Dataset contains duplicate column names."
        )

    return names


def validate_profile_dimensions(
    dataframe: pd.DataFrame,
) -> None:

    if not isinstance(
        dataframe,
        pd.DataFrame,
    ):
        raise DatasetProfileError(
            "Invalid dataset."
        )

    if dataframe.empty:
        raise DatasetProfileError(
            "Dataset contains no records."
        )

    rows, columns = dataframe.shape

    if (
        rows > MAX_DATASET_ROWS
        or columns > MAX_DATASET_COLUMNS
        or rows * columns > MAX_DATASET_CELLS
    ):
        raise DatasetLimitExceeded(
            "Dataset exceeds the permitted dimensions."
        )


def get_row_limit(
    column_count: int,
) -> int:

    return min(
        MAX_DATASET_ROWS,
        MAX_DATASET_CELLS // column_count,
    )


def load_csv_profile(
    path: Path,
) -> pd.DataFrame:

    with path.open(
        "r",
        encoding="utf-8-sig",
        newline="",
    ) as source:

        reader = csv.reader(source)

        try:
            columns = next(reader)
        except StopIteration as exc:
            raise DatasetProfileError(
                "Dataset is empty."
            ) from exc

        names = validate_column_names(columns)

        row_limit = get_row_limit(
            len(names)
        )

        row_count = 0

        for row in reader:

            if not row:
                continue

            if len(row) != len(names):
                raise DatasetProfileError(
                    "CSV rows contain inconsistent column counts."
                )

            row_count += 1

            if row_count > row_limit:
                raise DatasetLimitExceeded(
                    "Dataset exceeds the permitted dimensions."
                )

    dataframe = pd.read_csv(
        path,
        encoding="utf-8-sig",
        nrows=row_limit + 1,
        on_bad_lines="error",
    )

    dataframe.columns = names

    return dataframe


def load_excel_profile(
    path: Path,
) -> pd.DataFrame:

    validate_excel_archive(path)

    header = pd.read_excel(
        path,
        engine="openpyxl",
        sheet_name=0,
        header=None,
        nrows=1,
    )

    if header.empty:
        raise DatasetProfileError(
            "Excel worksheet is empty."
        )

    raw_columns = header.iloc[0].tolist()

    if any(
        pd.isna(column)
        for column in raw_columns
    ):
        raise DatasetProfileError(
            "Excel worksheet contains unnamed columns."
        )

    names = validate_column_names(
        raw_columns
    )

    row_limit = get_row_limit(
        len(names)
    )

    dataframe = pd.read_excel(
        path,
        engine="openpyxl",
        sheet_name=0,
        nrows=row_limit + 1,
    )

    if len(dataframe.columns) != len(names):
        raise DatasetProfileError(
            "Excel worksheet contains inconsistent columns."
        )

    dataframe.columns = names

    return dataframe


def load_profile_dataset(
    file_path: str,
) -> pd.DataFrame:

    path = Path(file_path)

    if not path.is_file():
        raise DatasetProfileError(
            "Dataset file is unavailable."
        )

    filename = validate_profile_filename(
        path.name
    )

    size = path.stat().st_size

    if size == 0:
        raise DatasetProfileError(
            "Dataset is empty."
        )

    if size > MAX_DATASET_BYTES:
        raise DatasetLimitExceeded(
            "Dataset exceeds the permitted upload size."
        )

    extension = Path(filename).suffix.lower()

    try:

        if extension == ".csv":

            dataframe = load_csv_profile(
                path
            )

        else:

            dataframe = load_excel_profile(
                path
            )

    except DatasetProfileError:
        raise

    except Exception as exc:
        raise DatasetProfileError(
            "Dataset could not be parsed."
        ) from exc

    validate_profile_dimensions(
        dataframe
    )

    return dataframe
