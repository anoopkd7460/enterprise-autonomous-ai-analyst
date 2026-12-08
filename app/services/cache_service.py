"""Optional authorization-scoped Redis response caching."""

import hashlib
from dataclasses import dataclass
import json

import pandas as pd
import redis

from app.core.config import settings
from app.utils.logger import get_logger


logger = get_logger(__name__)


CACHE_TTL_SECONDS = 60 * 60

redis_client = None
REDIS_AVAILABLE = None


def _get_redis_client():
    """
    Lazily create and validate the Redis connection.

    Returns:
        Redis client if available.
        None if Redis is disabled or unavailable.
    """

    global redis_client
    global REDIS_AVAILABLE

    if not settings.REDIS_ENABLED:
        REDIS_AVAILABLE = False
        return None

    if REDIS_AVAILABLE is True:
        return redis_client

    if REDIS_AVAILABLE is False:
        return None

    try:
        client = redis.Redis(
            host=settings.REDIS_HOST,
            port=settings.REDIS_PORT,
            password=settings.REDIS_PASSWORD or None,
            ssl=settings.REDIS_SSL,
            decode_responses=True,
            socket_connect_timeout=(
                settings.REDIS_CONNECT_TIMEOUT
            ),
            socket_timeout=(
                settings.REDIS_SOCKET_TIMEOUT
            ),
        )

        client.ping()

        redis_client = client
        REDIS_AVAILABLE = True

        logger.info(
            "Redis connection established successfully."
        )

        return redis_client

    except Exception as exc:
        REDIS_AVAILABLE = False

        logger.warning(
            "Redis unavailable, caching disabled: %s",
            exc,
        )

        return None


def _dataset_hash(
    dataframe,
) -> str | None:
    """
    Generate a deterministic fingerprint for a Pandas DataFrame.

    Returns:
        SHA-256 dataset fingerprint, or None when no valid
        DataFrame is provided.
    """

    if dataframe is None:
        return None

    try:
        if not isinstance(
            dataframe,
            pd.DataFrame,
        ):
            return None

        row_hash = pd.util.hash_pandas_object(
            dataframe,
            index=True,
        )

        metadata = (
            str(list(dataframe.columns))
            + str(
                list(
                    dataframe.dtypes.astype(str)
                )
            )
        )

        payload = (
            row_hash.values.tobytes()
            + metadata.encode()
        )

        return hashlib.sha256(
            payload
        ).hexdigest()

    except Exception as exc:
        logger.warning(
            "Could not generate dataset fingerprint: %s",
            exc,
        )

        return None


def _cache_key(
    question: str,
    dataset_hash: str | None = None,
) -> str:
    """
    Generate a deterministic cache key.
    """

    normalized_question = (
        question.strip().lower()
    )

    cache_input = normalized_question

    if dataset_hash:
        cache_input += (
            f":dataset:{dataset_hash}"
        )

    return (
        "qa:"
        + hashlib.sha256(
            cache_input.encode()
        ).hexdigest()
    )


@dataclass(frozen=True, slots=True)
class CacheAuthorizationContext:
    """Trusted authorization and revision information."""

    user_id: str
    allowed_tables: frozenset[str]
    allowed_document_ids: frozenset[str]
    allowed_dataset_ids: frozenset[str]
    data_revision: str
    advanced_workflow: bool = False
    advanced_rag: bool = False

    def __post_init__(self):
        if not isinstance(self.user_id, str) or not self.user_id.strip():
            raise ValueError("Authenticated user ID is required")

        if (
            not isinstance(self.data_revision, str)
            or not self.data_revision.strip()
        ):
            raise ValueError("Data revision is required")

        for permissions in (
            self.allowed_tables,
            self.allowed_document_ids,
            self.allowed_dataset_ids,
        ):
            if not isinstance(permissions, frozenset):
                raise ValueError("Immutable permissions are required")

            if any(
                not isinstance(value, str) or not value.strip()
                for value in permissions
            ):
                raise ValueError("Invalid cache permission identifier")

        if type(self.advanced_workflow) is not bool:
            raise ValueError("Invalid workflow configuration")

        if type(self.advanced_rag) is not bool:
            raise ValueError("Invalid retrieval configuration")


def _authorized_cache_key(
    question: str,
    authorization: CacheAuthorizationContext,
) -> str:
    """Generate a versioned, authorization-scoped cache key."""

    if not isinstance(authorization, CacheAuthorizationContext):
        raise ValueError("Cache authorization context is required")

    if not isinstance(question, str) or not question.strip():
        raise ValueError("A cache question is required")

    payload = {
        "user_id": authorization.user_id,
        "allowed_tables": sorted(
            authorization.allowed_tables
        ),
        "allowed_document_ids": sorted(
            authorization.allowed_document_ids
        ),
        "allowed_dataset_ids": sorted(
            authorization.allowed_dataset_ids
        ),
        "data_revision": authorization.data_revision,
        "advanced_workflow": authorization.advanced_workflow,
        "advanced_rag": authorization.advanced_rag,
        "question": question,
    }

    encoded = json.dumps(
        payload,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    ).encode("utf-8")

    return (
        "analyst:authorized:v1:"
        + hashlib.sha256(encoded).hexdigest()
    )


def get_cached_answer(
    question: str,
    dataframe=None,
    *,
    authorization: CacheAuthorizationContext | None = None,
) -> str | None:
    """Read a cached answer only within an explicit trusted scope."""

    if authorization is None or dataframe is not None:
        return None

    try:
        key = _authorized_cache_key(
            question,
            authorization,
        )

        client = _get_redis_client()

        if client is None:
            return None

        cached = client.get(key)

        if not cached:
            return None

        payload = json.loads(cached)

        if not isinstance(payload, dict):
            return None

        answer = payload.get("answer")

        if not isinstance(answer, str) or not answer.strip():
            return None

        logger.info("Authorized response cache hit")

        return answer

    except Exception as exc:
        logger.warning(
            "Cache read failed: %s",
            type(exc).__name__,
        )

        return None


def set_cached_answer(
    question: str,
    answer: str,
    dataframe=None,
    *,
    authorization: CacheAuthorizationContext | None = None,
) -> None:
    """Store an answer only within an explicit trusted scope."""

    if authorization is None or dataframe is not None:
        return

    if not isinstance(answer, str) or not answer.strip():
        return

    try:
        key = _authorized_cache_key(
            question,
            authorization,
        )

        client = _get_redis_client()

        if client is None:
            return

        client.setex(
            key,
            CACHE_TTL_SECONDS,
            json.dumps({"answer": answer}),
        )

        logger.info("Authorized response cached")

    except Exception as exc:
        logger.warning(
            "Cache write failed: %s",
            type(exc).__name__,
        )
