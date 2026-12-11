"""Opt-in tests against disposable local databases populated with synthetic units."""

import os
import pytest
from app.database.sources import Source, current, describe, connect, SourceError
from app.security.sql_execution import execute_authorized_sql
from app.security.sql_policy import SQLPolicyError
from app.agents import sql_agent
from app.workflows import graph, advanced_graph
from app.security import sql_execution


@pytest.mark.skipif(
    not os.getenv("PHASE14_TEST_PASSWORD"), reason="Isolated DB pair required"
)
@pytest.mark.parametrize("engine,port", [("mysql", 53306), ("postgresql", 55433)])
def test_external_source(engine, port, monkeypatch):
    source = Source(
        engine=engine,
        host="127.0.0.1",
        port=port,
        username="reader",
        password=os.environ["PHASE14_TEST_PASSWORD"],
        database="fixture",
        tables=["sales"],
    )
    monkeypatch.setenv("SOURCE_TARGETS", source.target)
    monkeypatch.setenv("SOURCE_LOCAL_DEV", "1")
    assert "units" in describe(source)
    token = current.set(source)
    try:

        def generate(prompt, message):
            if prompt == sql_agent.EXPLAIN_SYSTEM_PROMPT:
                assert "100" in message
                return "Total: 100"
            assert ("MySQL" if engine == "mysql" else "PostgreSQL") in prompt
            assert source.password.get_secret_value() not in prompt + message
            return "SELECT SUM(units) AS total FROM sales"

        monkeypatch.setattr(sql_agent, "chat", generate)
        _, result = sql_agent.generate_sql_with_retry("Total units?", source.allowed)
        assert int(result.iloc[0, 0]) == 100
        monkeypatch.setattr(graph, "chat", lambda *args, **kwargs: "sql")
        monkeypatch.setattr(
            advanced_graph,
            "synthesize_advanced_answer",
            lambda state: state["sql_result"]["explanation"],
        )
        for mode in ("false", "true"):
            monkeypatch.setenv("ADVANCED_WORKFLOW_ENABLED", mode)
            answer = graph.analyze_with_details(
                "Total units?",
                allowed_tables=source.allowed,
                allowed_document_ids=frozenset(),
            )
            assert "100" in answer["final_answer"]
        with connect(source) as conn:
            if engine == "mysql":
                assert (
                    conn.exec_driver_sql(
                        "SELECT @@session.max_execution_time"
                    ).scalar_one()
                    == 10000
                )
            else:
                assert (
                    conn.exec_driver_sql("SHOW transaction_read_only").scalar_one()
                    == "on"
                )
        monkeypatch.setattr(sql_execution, "MAX_RESULT_ROWS", 1)
        with pytest.raises(SQLPolicyError):
            execute_authorized_sql("SELECT units FROM sales", source.allowed)
        with pytest.raises(SQLPolicyError):
            execute_authorized_sql("SELECT * FROM other.sales", source.allowed)
        with pytest.raises(SourceError):
            with connect(source) as conn:
                conn.exec_driver_sql("DELETE FROM sales WHERE 1=0")
    finally:
        current.reset(token)
