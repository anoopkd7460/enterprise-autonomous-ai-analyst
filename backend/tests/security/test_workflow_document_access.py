"""Tests for document authorization across analysis workflows."""

from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.agents import document_agent
from app.api import routes
from app.api.main import app
from app.auth.resource_dependencies import get_allowed_document_ids
from app.auth.resource_service import ResourceAccessDenied
from app.workflows import graph


DOCUMENT_ID = str(uuid4())
ALLOWED = frozenset({DOCUMENT_ID})


@pytest.mark.parametrize(
    "permissions",
    [ALLOWED, frozenset()],
)
def test_api_forwards_document_permissions(
    authenticated_client,
    monkeypatch,
    permissions,
):
    monkeypatch.setitem(
        app.dependency_overrides,
        get_allowed_document_ids,
        lambda: permissions,
    )

    analysis = MagicMock(
        return_value={
            "final_answer": "Analysis completed"
        }
    )

    monkeypatch.setattr(
        routes,
        "analyze_with_details",
        analysis,
    )

    response = authenticated_client.post(
        "/api/v1/analyze",
        data={"question": "Explain the report"},
    )

    assert response.status_code == 200

    assert (
        analysis.call_args.kwargs["allowed_document_ids"]
        == permissions
    )


@pytest.mark.parametrize(
    "advanced",
    ["false", "true"],
)
def test_compiled_workflow_preserves_document_permissions(
    monkeypatch,
    advanced,
):
    monkeypatch.setenv(
        "ADVANCED_WORKFLOW_ENABLED",
        advanced,
    )

    monkeypatch.setenv(
        "ADVANCED_RAG_ENABLED",
        "false",
    )

    monkeypatch.setattr(
        graph,
        "chat",
        lambda *args, **kwargs: "document",
    )

    dense = MagicMock(
        return_value=["Authorized report evidence"]
    )

    monkeypatch.setattr(
        document_agent,
        "retrieve_authorized_chunks",
        dense,
    )

    monkeypatch.setattr(
        document_agent,
        "chat",
        lambda *args, **kwargs: "Authorized document answer",
    )

    result = graph.analyze_with_details(
        "Explain the report",
        allowed_tables=frozenset(),
        allowed_document_ids=ALLOWED,
    )

    dense.assert_called_once_with(
        "Explain the report",
        ALLOWED,
        top_k=4,
    )

    assert result["doc_result"] is not None


@pytest.mark.parametrize(
    "advanced",
    ["false", "true"],
)
def test_compiled_workflow_denies_missing_permissions(
    monkeypatch,
    advanced,
):
    monkeypatch.setenv(
        "ADVANCED_WORKFLOW_ENABLED",
        advanced,
    )

    monkeypatch.setattr(
        graph,
        "chat",
        lambda *args, **kwargs: "document",
    )

    dense = MagicMock()

    monkeypatch.setattr(
        document_agent,
        "retrieve_authorized_chunks",
        dense,
    )

    with pytest.raises(ResourceAccessDenied):
        graph.analyze_with_details(
            "Explain the report",
            allowed_tables=frozenset(),
            allowed_document_ids=None,
        )

    dense.assert_not_called()


def test_document_access_error_returns_forbidden(
    authenticated_client,
    monkeypatch,
):
    analysis = MagicMock(
        side_effect=ResourceAccessDenied(
            "Confidential document identifier"
        )
    )

    monkeypatch.setattr(
        routes,
        "analyze_with_details",
        analysis,
    )

    response = authenticated_client.post(
        "/api/v1/analyze",
        data={"question": "Explain the report"},
    )

    assert response.status_code == 403

    assert response.json() == {
        "detail": "The requested resource access is not permitted."
    }

    assert "Confidential document identifier" not in response.text


@pytest.mark.parametrize(
    "method",
    ["answer_question", "retrieve_document_context"],
)
def test_public_document_agent_functions_fail_closed(
    monkeypatch,
    method,
):
    dense = MagicMock()
    hybrid = MagicMock()
    llm = MagicMock()

    monkeypatch.setattr(
        document_agent,
        "retrieve_authorized_chunks",
        dense,
    )

    monkeypatch.setattr(
        document_agent,
        "retrieve_authorized_hybrid_chunks",
        hybrid,
    )

    monkeypatch.setattr(
        document_agent,
        "chat",
        llm,
    )

    with pytest.raises(ResourceAccessDenied):
        getattr(document_agent, method)(
            "Show confidential records"
        )

    dense.assert_not_called()
    hybrid.assert_not_called()
    llm.assert_not_called()


@pytest.mark.parametrize(
    "advanced",
    ["false", "true"],
)
def test_empty_permissions_never_retrieve_documents(
    monkeypatch,
    advanced,
):
    monkeypatch.setenv(
        "ADVANCED_WORKFLOW_ENABLED",
        advanced,
    )

    monkeypatch.setattr(
        graph,
        "chat",
        lambda *args, **kwargs: "document",
    )

    dense = MagicMock()
    hybrid = MagicMock()
    llm = MagicMock()

    monkeypatch.setattr(
        document_agent,
        "retrieve_authorized_chunks",
        dense,
    )

    monkeypatch.setattr(
        document_agent,
        "retrieve_authorized_hybrid_chunks",
        hybrid,
    )

    monkeypatch.setattr(
        document_agent,
        "chat",
        llm,
    )

    graph.analyze_with_details(
        "Explain the report",
        allowed_tables=frozenset(),
        allowed_document_ids=frozenset(),
    )

    dense.assert_not_called()
    hybrid.assert_not_called()
    llm.assert_not_called()
