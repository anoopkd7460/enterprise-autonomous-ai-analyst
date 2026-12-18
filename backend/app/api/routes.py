"""
FastAPI backend exposing the Planner Agent over HTTP.

This lets any client (web, mobile, another service) call the
agent without needing direct Python access to this codebase.
"""

import json
from uuid import UUID
from app.api.source_routes import selected

from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Annotated
from fastapi import Depends

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from plotly.utils import PlotlyJSONEncoder

from app.analytics.dataset_limits import (
    MAX_DATASET_BYTES,
    MAX_DATASET_ROWS,
    MAX_DATASET_COLUMNS,
    MAX_DATASET_CELLS,
)

from app.analytics.data_loader import (
    SUPPORTED_EXTENSIONS,
    load_dataset,
)
from app.api.schemas import (
    AnalyzeResponse,
    HealthResponse,
)
from app.core.exceptions import (
    AIServiceError,
    AnalysisTimeoutError,
)
from app.utils.logger import get_logger
from app.workflows.graph import analyze_with_details

from app.auth.models import User
from sqlalchemy.orm import Session
from app.auth.auth_db import get_auth_session
from app.api.schemas import DocumentUploadResponse
from app.services.document_service import (
    MAX_DOCUMENT_BYTES,
    DocumentIngestionError,
    DocumentValidationError,
    ingest_document,
    validate_document_filename,
)
from app.security.sql_policy import SQLPolicyError
from app.auth.sql_dependencies import get_allowed_sql_tables
from app.auth.resource_dependencies import get_allowed_document_ids
from app.auth.resource_service import ResourceAccessDenied
from app.auth.permissions import (
    Permission, require_permission,
)


logger = get_logger(__name__)





router = APIRouter(
    prefix="/api/v1",
    tags=["AI Analyst"],
)


@router.get(
    "/health",
    response_model=HealthResponse,
)
def health_check() -> HealthResponse:
    """Check whether the API service is running."""

    return HealthResponse(
        status="healthy",
        service="enterprise-autonomous-ai-analyst",
    )


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
)
def analyze(
    question: str = Form(..., min_length=3),
    file: UploadFile | None = File(None),
    current_user: Annotated[
        User,
        Depends(
            require_permission(
                Permission.RUN_ANALYSIS
            )
        ),
    ] = None,
    allowed_tables: frozenset[str] = Depends(get_allowed_sql_tables),
    source_id: Annotated[UUID | None, Form()] = None,
    session: Session = Depends(get_auth_session),
    allowed_document_ids: frozenset[str] = Depends(get_allowed_document_ids),
) -> AnalyzeResponse:
    """
    Analyze a business question.

    A CSV/Excel file can optionally be uploaded.
    If a file is provided, it is loaded into a DataFrame
    and passed to the LangGraph workflow.
    """

    temporary_file = None

    try:

        logger.info(
            "Authenticated analysis request from user_id=%s",
            current_user.id,
        )


        dataframe = None
        dataset_metadata = None

        # Optional dataset processing

        if file is not None:
            filename = file.filename or ""
            extension = Path(filename).suffix.lower()

            if extension not in SUPPORTED_EXTENSIONS:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Unsupported file type: {extension}. "
                        f"Supported types: "
                        f"{sorted(SUPPORTED_EXTENSIONS)}"
                    ),
                )

            logger.info(
                "Dataset upload received"
            )

            total_bytes = 0

            with NamedTemporaryFile(
                delete=False,
                suffix=extension,
            ) as temporary_file:

                while True:
                    block = file.file.read(64 * 1024)

                    if not block:
                        break

                    total_bytes += len(block)

                    if total_bytes > MAX_DATASET_BYTES:
                        raise HTTPException(
                            status_code=413,
                            detail="Dataset exceeds the permitted upload size.",
                        )

                    temporary_file.write(block)

            if total_bytes == 0:
                raise HTTPException(
                    status_code=400,
                    detail="Uploaded dataset is empty.",
                )

            try:
                dataframe = load_dataset(
                    temporary_file.name
                )

            except Exception as exc:
                raise HTTPException(
                    status_code=400,
                    detail="Uploaded dataset could not be parsed.",
                ) from exc

            rows, columns = dataframe.shape

            if dataframe.empty:
                raise HTTPException(
                    status_code=400,
                    detail="Uploaded dataset contains no records.",
                )

            if (
                rows > MAX_DATASET_ROWS
                or columns > MAX_DATASET_COLUMNS
                or rows * columns > MAX_DATASET_CELLS
            ):
                raise HTTPException(
                    status_code=413,
                    detail="Dataset exceeds the permitted dimensions.",
                )

            logger.info(
                "Uploaded dataset loaded: rows=%d columns=%d",
                len(dataframe),
                len(dataframe.columns),
            )

            dataset_metadata = {
                "filename": filename,
                "rows": len(dataframe),
                "columns": len(dataframe.columns),
                "numeric_columns": len(
                    dataframe.select_dtypes(
                        include="number"
                    ).columns
                ),
                "missing_values": int(
                    dataframe.isna().sum().sum()
                ),
            }

        # Run AI workflow

        with selected(session, current_user, source_id, allowed_tables) as scope:
            result = analyze_with_details(
                question,
                dataframe=dataframe,
                allowed_tables=scope,
                allowed_document_ids=allowed_document_ids,
            )

        answer = result["final_answer"]

        # Serialize optional chart

        chart = None

        analytics_result = result.get(
            "analytics_result"
        )

        if analytics_result:
            chart_figure = analytics_result.get(
                "chart"
            )

            if chart_figure is not None:
                try:
                    chart = json.loads(
                        json.dumps(
                            chart_figure.to_dict(),
                            cls=PlotlyJSONEncoder,
                        )
                    )

                except Exception as exc:
                    logger.exception(
                        "Failed to serialize chart: %s",
                        exc,
                    )

                    # Chart failure should not make the
                    # entire analysis request fail.
                    chart = None

        return AnalyzeResponse(
            question=question,
            answer=answer,
            chart=chart,
            dataset_metadata=dataset_metadata,
        )

    # Expected HTTP errors

    except ResourceAccessDenied as exc:
        logger.warning(
            "Document request rejected by authorization policy"
        )

        raise HTTPException(
            status_code=403,
            detail="The requested resource access is not permitted.",
        ) from exc

    except SQLPolicyError as exc:
        logger.warning(
            "SQL request rejected by security policy"
        )

        raise HTTPException(
            status_code=403,
            detail=(
                "The requested SQL analysis is not permitted."
            ),
        ) from exc

    except HTTPException:
        raise

    # Dataset/file errors

    except FileNotFoundError as exc:
        logger.exception(
            "Uploaded dataset could not be found."
        )

        raise HTTPException(
            status_code=400,
            detail=str(exc),
        ) from exc

    except ValueError as exc:
        logger.exception(
            "Invalid dataset."
        )

        raise HTTPException(
            status_code=400,
            detail=str(exc),
        ) from exc

    # AI service failures

    except AIServiceError as exc:
        logger.exception(
            "AI service failure."
        )

        raise HTTPException(
            status_code=503,
            detail=(
                "The AI service is temporarily unavailable. "
                "Please try again later."
            ),
        ) from exc

    # Analysis timeout

    except AnalysisTimeoutError as exc:
        logger.exception(
            "Analysis timed out."
        )

        raise HTTPException(
            status_code=504,
            detail=(
                "The analysis request timed out. "
                "Please try again."
            ),
        ) from exc

    # Unexpected application failure

    except Exception as exc:
        logger.exception(
            "Analysis request failed."
        )

        # Do not expose internal exception details to clients.
        raise HTTPException(
            status_code=500,
            detail=(
                "Unable to process the analysis request."
            ),
        ) from exc

    finally:
        # Temporary file cleanup

        if temporary_file is not None:
            try:
                Path(
                    temporary_file.name
                ).unlink(
                    missing_ok=True
                )

            except Exception:
                logger.warning(
                    "Failed to remove temporary file: %s",
                    temporary_file.name,
                )


@router.post(
    "/documents",
    response_model=DocumentUploadResponse,
    status_code=201,
)
def upload_document(
    current_user: Annotated[
        User,
        Depends(
            require_permission(
                Permission.RUN_ANALYSIS
            )
        ),
    ],
    session: Annotated[
        Session,
        Depends(get_auth_session),
    ],
    file: UploadFile = File(...),
) -> DocumentUploadResponse:
    """Upload and index an authenticated user's document."""

    temporary_path = None

    try:
        filename = validate_document_filename(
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

                if total_bytes > MAX_DOCUMENT_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail="Document exceeds the permitted upload size.",
                    )

                temporary_file.write(block)

        result = ingest_document(
            session,
            current_user,
            str(temporary_path),
            filename,
        )

        return DocumentUploadResponse(
            **result
        )

    except ResourceAccessDenied as exc:
        raise HTTPException(
            status_code=403,
            detail="Document ingestion is not permitted.",
        ) from exc

    except DocumentValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        ) from exc

    except DocumentIngestionError as exc:
        raise HTTPException(
            status_code=503,
            detail="Unable to index the document.",
        ) from exc

    finally:
        if temporary_path is not None:
            try:
                temporary_path.unlink(
                    missing_ok=True
                )
            except OSError:
                logger.warning(
                    "Document temporary-file cleanup failed."
                )
