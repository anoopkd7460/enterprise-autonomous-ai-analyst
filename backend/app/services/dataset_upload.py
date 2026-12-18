"""Bounded temporary dataset loading."""

from pathlib import Path
from tempfile import NamedTemporaryFile

import pandas as pd
from fastapi import UploadFile

from app.analytics.dataset_limits import MAX_DATASET_BYTES

from app.analytics.profile_loader import (
    DatasetLimitExceeded,
    DatasetProfileError,
    load_profile_dataset,
    validate_profile_filename,
)

from app.utils.logger import get_logger


logger = get_logger(__name__)


def load_uploaded_dataset(
    file: UploadFile,
) -> tuple[pd.DataFrame, str, int]:

    filename = validate_profile_filename(
        file.filename or ""
    )

    extension = Path(filename).suffix.lower()

    temporary_path = None
    total_bytes = 0

    try:

        file.file.seek(0)

        with NamedTemporaryFile(
            delete=False,
            suffix=extension,
        ) as temporary_file:

            temporary_path = Path(
                temporary_file.name
            )

            while True:

                block = file.file.read(64 * 1024)

                if not block:
                    break

                total_bytes += len(block)

                if total_bytes > MAX_DATASET_BYTES:
                    raise DatasetLimitExceeded(
                        "Dataset exceeds the permitted upload size."
                    )

                temporary_file.write(block)

        if total_bytes == 0:
            raise DatasetProfileError(
                "Dataset is empty."
            )

        dataframe = load_profile_dataset(
            str(temporary_path)
        )

        return dataframe, filename, total_bytes

    finally:

        if temporary_path is not None:

            try:
                temporary_path.unlink(
                    missing_ok=True
                )

            except OSError:
                logger.warning(
                    "Dataset temporary-file cleanup failed."
                )
