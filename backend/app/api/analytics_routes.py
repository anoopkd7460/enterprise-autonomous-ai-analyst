"""Authenticated deterministic dataset analytics endpoints."""

from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Response,
    UploadFile,
)

from pydantic import ValidationError

from app.analytics.analytics_executor import (
    AnalyticsExecutionError,
    execute_dataset_analytics,
)

from app.analytics.profile_loader import (
    DatasetLimitExceeded,
    DatasetProfileError,
)

from app.api.analytics_schemas import (
    AnalyticsRequest,
    AnalyticsResponse,
)

from app.auth.models import User

from app.auth.permissions import (
    Permission,
    require_permission,
)

from app.services.dataset_upload import (
    load_uploaded_dataset,
)

from app.utils.logger import get_logger


logger = get_logger(__name__)

router = APIRouter(
    prefix="/api/v1/analytics",
    tags=["Analytics"],
)

MAX_CONFIGURATION_LENGTH = 4096

NO_CACHE_HEADERS = {
    "Cache-Control": "no-store, private"
}


@router.post(
    "/execute",
    response_model=AnalyticsResponse,
)
def execute_analytics(

    current_user: Annotated[
        User,
        Depends(
            require_permission(
                Permission.RUN_ANALYSIS
            )
        ),
    ],

    response: Response,

    configuration: str = Form(...),

    file: UploadFile = File(...),

) -> AnalyticsResponse:

    if not current_user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Analytics execution is not permitted.",
            headers=NO_CACHE_HEADERS,
        )

    if (
        not configuration
        or len(configuration) > MAX_CONFIGURATION_LENGTH
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid analytics configuration.",
            headers=NO_CACHE_HEADERS,
        )

    try:

        request = AnalyticsRequest.model_validate_json(
            configuration
        )

    except ValidationError as exc:

        raise HTTPException(
            status_code=422,
            detail="Invalid analytics configuration.",
            headers=NO_CACHE_HEADERS,
        ) from exc

    try:

        dataframe, filename, _ = load_uploaded_dataset(
            file
        )

        result = execute_dataset_analytics(
            dataframe=dataframe,
            filename=filename,
            request=request,
        )

        response.headers.update(
            NO_CACHE_HEADERS
        )

        logger.info(
            "Dataset analytics completed: "
            "user_id=%s operation=%s rows=%d",
            current_user.id,
            request.operation,
            result.analyzed_rows,
        )

        return result

    except DatasetLimitExceeded as exc:

        raise HTTPException(
            status_code=413,
            detail="Dataset exceeds the permitted limits.",
            headers=NO_CACHE_HEADERS,
        ) from exc

    except DatasetProfileError as exc:

        raise HTTPException(
            status_code=400,
            detail="Dataset is invalid or could not be parsed.",
            headers=NO_CACHE_HEADERS,
        ) from exc

    except AnalyticsExecutionError as exc:

        raise HTTPException(
            status_code=400,
            detail=str(exc),
            headers=NO_CACHE_HEADERS,
        ) from exc

    except Exception as exc:

        logger.error(
            "Dataset analytics failed: error_type=%s",
            type(exc).__name__,
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to complete dataset analytics.",
            headers=NO_CACHE_HEADERS,
        ) from exc
