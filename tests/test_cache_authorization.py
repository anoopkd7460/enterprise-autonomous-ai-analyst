"""Tests for authorization-scoped response caching."""

import json
from dataclasses import replace
from unittest.mock import MagicMock

import pandas as pd
import pytest

from app.services import cache_service


@pytest.fixture
def authorization():
    return cache_service.CacheAuthorizationContext(
        user_id="analyst-a",
        allowed_tables=frozenset({"public.sales"}),
        allowed_document_ids=frozenset({"document-a"}),
        allowed_dataset_ids=frozenset(),
        data_revision="revision-1",
    )


@pytest.fixture
def redis_mock(monkeypatch):
    client = MagicMock()
    connection = MagicMock(return_value=client)

    monkeypatch.setattr(
        cache_service,
        "_get_redis_client",
        connection,
    )

    return client, connection


def test_same_authorization_produces_same_key(authorization):
    first = cache_service._authorized_cache_key(
        "Show revenue",
        authorization,
    )

    second = cache_service._authorized_cache_key(
        "Show revenue",
        authorization,
    )

    assert first == second


@pytest.mark.parametrize(
    "changes",
    [
        {"user_id": "analyst-b"},
        {"allowed_tables": frozenset({"public.inventory"})},
        {"allowed_document_ids": frozenset({"document-b"})},
        {"allowed_document_ids": frozenset()},
        {"allowed_dataset_ids": frozenset({"dataset-b"})},
        {"data_revision": "revision-2"},
        {"advanced_workflow": True},
        {"advanced_rag": True},
    ],
)
def test_security_context_changes_cache_key(
    authorization,
    changes,
):
    changed = replace(
        authorization,
        **changes,
    )

    original_key = cache_service._authorized_cache_key(
        "Show revenue",
        authorization,
    )

    changed_key = cache_service._authorized_cache_key(
        "Show revenue",
        changed,
    )

    assert original_key != changed_key


def test_authorized_key_preserves_question_case(authorization):
    first = cache_service._authorized_cache_key(
        "Show product ABC",
        authorization,
    )

    second = cache_service._authorized_cache_key(
        "Show product abc",
        authorization,
    )

    assert first != second


def test_permissions_order_does_not_change_key(authorization):
    first = replace(
        authorization,
        allowed_tables=frozenset([
            "public.sales",
            "public.inventory",
        ]),
    )

    second = replace(
        authorization,
        allowed_tables=frozenset([
            "public.inventory",
            "public.sales",
        ]),
    )

    assert cache_service._authorized_cache_key(
        "Show revenue",
        first,
    ) == cache_service._authorized_cache_key(
        "Show revenue",
        second,
    )


def test_missing_authorization_never_accesses_redis(redis_mock):
    _, connection = redis_mock

    assert cache_service.get_cached_answer(
        "Confidential report"
    ) is None

    cache_service.set_cached_answer(
        "Confidential report",
        "Private information",
    )

    connection.assert_not_called()


def test_uploaded_dataset_is_never_cached(
    authorization,
    redis_mock,
):
    _, connection = redis_mock

    dataframe = pd.DataFrame({
        "private_revenue": [100000]
    })

    assert cache_service.get_cached_answer(
        "Show revenue",
        dataframe=dataframe,
        authorization=authorization,
    ) is None

    cache_service.set_cached_answer(
        "Show revenue",
        "Private revenue",
        dataframe=dataframe,
        authorization=authorization,
    )

    connection.assert_not_called()


def test_legacy_and_authorized_namespaces_are_separate(
    authorization,
):
    legacy_key = cache_service._cache_key(
        "Show revenue"
    )

    authorized_key = cache_service._authorized_cache_key(
        "Show revenue",
        authorization,
    )

    assert legacy_key != authorized_key

    assert authorized_key.startswith(
        "analyst:authorized:v1:"
    )


def test_authorized_cache_read(
    authorization,
    redis_mock,
):
    client, _ = redis_mock

    client.get.return_value = json.dumps({
        "answer": "Authorized sales answer"
    })

    result = cache_service.get_cached_answer(
        "Show revenue",
        authorization=authorization,
    )

    assert result == "Authorized sales answer"

    client.get.assert_called_once_with(
        cache_service._authorized_cache_key(
            "Show revenue",
            authorization,
        )
    )


def test_authorized_cache_write(
    authorization,
    redis_mock,
):
    client, _ = redis_mock

    cache_service.set_cached_answer(
        "Show revenue",
        "Authorized sales answer",
        authorization=authorization,
    )

    client.setex.assert_called_once()

    key, ttl, payload = client.setex.call_args.args

    assert key == cache_service._authorized_cache_key(
        "Show revenue",
        authorization,
    )

    assert ttl == cache_service.CACHE_TTL_SECONDS

    assert json.loads(payload) == {
        "answer": "Authorized sales answer"
    }


def test_cross_user_cache_isolation(
    authorization,
    redis_mock,
):
    client, _ = redis_mock
    storage = {}

    def store(key, ttl, value):
        storage[key] = value

    client.setex.side_effect = store
    client.get.side_effect = storage.get

    cache_service.set_cached_answer(
        "Explain the report",
        "User A confidential evidence",
        authorization=authorization,
    )

    other_user = replace(
        authorization,
        user_id="analyst-b",
    )

    assert cache_service.get_cached_answer(
        "Explain the report",
        authorization=other_user,
    ) is None

    assert cache_service.get_cached_answer(
        "Explain the report",
        authorization=authorization,
    ) == "User A confidential evidence"


def test_revoked_permission_cannot_reuse_cached_answer(
    authorization,
    redis_mock,
):
    client, _ = redis_mock
    storage = {}

    def store(key, ttl, value):
        storage[key] = value

    client.setex.side_effect = store
    client.get.side_effect = storage.get

    cache_service.set_cached_answer(
        "Explain the report",
        "Protected document evidence",
        authorization=authorization,
    )

    revoked = replace(
        authorization,
        allowed_document_ids=frozenset(),
    )

    assert cache_service.get_cached_answer(
        "Explain the report",
        authorization=revoked,
    ) is None


@pytest.mark.parametrize(
    "changes",
    [
        {"user_id": ""},
        {"data_revision": ""},
        {"allowed_tables": {"public.sales"}},
        {"allowed_document_ids": frozenset({""})},
    ],
)
def test_invalid_cache_context_is_rejected(
    authorization,
    changes,
):
    with pytest.raises(ValueError):
        replace(
            authorization,
            **changes,
        )


@pytest.mark.parametrize(
    "payload",
    [
        "invalid JSON",
        '{"answer": 123}',
        '{"answer": ""}',
        '{"invalid": "response"}',
        '[]',
    ],
)
def test_invalid_cache_payload_is_ignored(
    authorization,
    redis_mock,
    payload,
):
    client, _ = redis_mock
    client.get.return_value = payload

    assert cache_service.get_cached_answer(
        "Show revenue",
        authorization=authorization,
    ) is None


def test_redis_read_failure_is_nonfatal(
    authorization,
    redis_mock,
):
    client, _ = redis_mock

    client.get.side_effect = RuntimeError(
        "Redis unavailable"
    )

    assert cache_service.get_cached_answer(
        "Show revenue",
        authorization=authorization,
    ) is None


def test_redis_write_failure_is_nonfatal(
    authorization,
    redis_mock,
):
    client, _ = redis_mock

    client.setex.side_effect = RuntimeError(
        "Redis unavailable"
    )

    cache_service.set_cached_answer(
        "Show revenue",
        "Answer",
        authorization=authorization,
    )

    client.setex.assert_called_once()
