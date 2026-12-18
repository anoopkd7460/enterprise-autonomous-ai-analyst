
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Response,
    UploadFile,
)

from app.analytics.dataset_limits import (
    MAX_DATASET_BYTES,
)

from app.analytics.profile_loader import (
    DatasetLimitExceeded,
    DatasetProfileError,
    load_profile_dataset,
    validate_profile_filename,
)

from app.analytics.dataset_profiler import (
    profile_dataset,
)

from app.api.dataset_schemas import (
    DatasetProfileResponse,
)

from app.auth.models import User

from app.auth.permissions import (
    Permission,
    require_permission,
)

from app.utils.logger import get_logger


logger = get_logger(__name__)


router = APIRouter(
    prefix="/api/v1/datasets",
    tags=["Datasets"],
)


@router.post(
    "/profile",
    response_model=DatasetProfileResponse,
)
def profile_uploaded_dataset(

    current_user: Annotated[
        User,
        Depends(
            require_permission(
                Permission.RUN_ANALYSIS
            )
        ),
    ],

    response: Response,

    file: UploadFile = File(...),

) -> DatasetProfileResponse:

    temporary_path = None

    try:

        if not current_user.is_active:

            raise HTTPException(
                status_code=403,
                detail="Dataset profiling is not permitted.",
            )

        filename = validate_profile_filename(
            file.filename or ""
        )

        extension = Path(filename).suffix.lower()

        total_bytes = 0

        with NamedTemporaryFile(
            delete=False,
            suffix=extension,
        ) as temporary_file:

            temporary_path = Path(
                temporary_file.name
            )

            while True:

                block = file.file.read(
                    64 * 1024
                )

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

        result = profile_dataset(
            dataframe,
            filename,
            total_bytes,
        )

        response.headers[
            "Cache-Control"
        ] = "no-store, private"

        logger.info(
            "Dataset profiling completed: user_id=%s rows=%d columns=%d",
            current_user.id,
            result.summary.rows,
            result.summary.columns,
        )

        return result

    except DatasetLimitExceeded as exc:

        raise HTTPException(
            status_code=413,
            detail=str(exc),
            headers={
                "Cache-Control": "no-store"
            },
        ) from exc

    except DatasetProfileError as exc:

        raise HTTPException(
            status_code=400,
            detail=str(exc),
            headers={
                "Cache-Control": "no-store"
            },
        ) from exc

    except HTTPException:
        raise

    except Exception as exc:

        logger.error(
            "Dataset profiling failed: error_type=%s",
            type(exc).__name__,
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to profile the dataset.",
            headers={
                "Cache-Control": "no-store"
            },
        ) from exc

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
