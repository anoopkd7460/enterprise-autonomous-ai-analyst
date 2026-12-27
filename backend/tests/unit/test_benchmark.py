import json

import pandas as pd
import pytest

from scripts.benchmark import SAMPLE, TABLES, execute, score, summarize, usage_report
from scripts.benchmark_cases import CASES
from app.security.sql_policy import SQLPolicyError


def test_scripted_graph(tmp_path, monkeypatch):
    from scripts import benchmark as runner
    path = tmp_path / "result.json"
    monkeypatch.setattr("sys.argv", ["benchmark", "--output", str(path)])
    status = runner.main()
    report = json.loads(path.read_text())
    print("Phase 16 summary", report["metrics"], report["latency_ms"])
    assert status == 0, [row for row in report["cases"] if not row["checks"]["task"]]
    assert report["mode"] == "scripted"
    assert report["metrics"]["task"]["passed"] == len(CASES)
    assert report["usage"]["input_tokens"] is None


def test_right_text_cannot_hide_wrong_sql_or_route():
    checks = score(CASES[0], {"route": "document", "final_answer": "1,349,000"}, {"scalar": 0})
    assert checks["answer"] and not checks["routing"] and not checks["sql"] and not checks["task"]


def test_combined_requires_correct_evidence():
    checks = score(CASES[-1], {"route": "both", "final_answer": "1349000 campaign pause"},
                   {"scalar": 1349000, "first": "returns"})
    assert not checks["retrieval_at_1"] and not checks["task"]


def test_wrong_number_and_missing_tool_fail():
    checks = score(CASES[4], {"route": "analytics", "final_answer": "1200000"}, {})
    assert not checks["answer"] and not checks["analytics"] and not checks["task"]


def test_sandbox_rejects_writes():
    with pytest.raises(SQLPolicyError):
        execute("DELETE FROM public.sales", TABLES, pd.read_csv(SAMPLE))


def test_usage_and_partial_data():
    usage = usage_report([(10, 20), (90, 30)], [2, 4])
    assert usage == {"input_tokens": 100, "output_tokens": 50, "estimated_usd": 0.0004}
    assert usage_report([(1, 2)], None)["estimated_usd"] is None
    assert usage_report([(1, 2), (None, None)], [1, 2]) is None


def test_failures_count_and_partial_cost_is_unknown():
    rows = [{"ms": 1, "checks": {"task": True}, "usage": usage_report([(1, 1)], [1, 2])},
            {"ms": 8, "checks": {"task": False}, "usage": None}]
    summary = summarize(rows)
    assert summary["metrics"]["task"]["accuracy"] == 0.5
    assert summary["latency_ms"] == {"p50": 1, "p95": 8}
    assert summary["usage"]["estimated_usd"] is None


def test_retry_logging_restores_levels():
    import logging
    from scripts.benchmark_metrics import RetryStats

    stats = RetryStats()
    sdk = logging.getLogger("openai._base_client")
    before = sdk.level
    with stats.capture():
        logging.getLogger("httpx2").info('POST https://api.groq.com/openai/v1/chat/completions "HTTP/1.1 429 Too Many Requests"')
        sdk.info("Retrying request to /chat/completions in 6.000000 seconds")
    assert (stats.count, stats.seconds, stats.limited) == (1, 6, 1)
    assert sdk.level == before and stats not in sdk.handlers


def test_pacer(monkeypatch):
    from scripts import benchmark_metrics as m
    from types import SimpleNamespace
    waits = []
    monkeypatch.setattr(m, "time", SimpleNamespace(monotonic=lambda: 10, sleep=waits.append))
    pacer = m.RequestPacer(6)
    pacer.before_request()
    pacer.before_request()
    assert waits == [6] and pacer.wait == 6


@pytest.mark.parametrize("query,status", [
    ("SELECT region, SUM(revenue) FROM public.sales GROUP BY region", "unexpected_shape"),
    ("SELECT SUM(revenue) FROM public.sales WHERE region='North'", "wrong_value"),
    ("SELECT SUM(revenue) FROM public.sales", "match"),
])
def test_combined_live_adapter_without_network(monkeypatch, query, status):
    from types import SimpleNamespace
    from app.llm import client
    from scripts.benchmark import benchmark
    from scripts.benchmark_cases import REPLIES

    replies = iter([query, *REPLIES["combined"][1:]])
    prompts = []

    def fake(**kwargs):
        prompts.append(kwargs["messages"][0]["content"])
        return SimpleNamespace(usage=SimpleNamespace(prompt_tokens=10, completion_tokens=2),
                               choices=[SimpleNamespace(message=SimpleNamespace(content=next(replies)))])
    monkeypatch.setattr(client.client.chat.completions, "create", fake)
    report = benchmark(live=True, rates=[1, 2], case_id="combined")
    assert "separate request for an explanation" in prompts[0]
    assert report["usage"]["input_tokens"] == 40
    assert report["usage"]["estimated_usd"] == pytest.approx(56 / 1e6)
    row, = report["cases"]
    attempt, = row["sql_attempts"]
    assert attempt["status"] == status
    assert attempt["query"] == query and attempt["preview"]
    assert row["checks"]["task"] == (status == "match")
    assert row["checks"]["answer"]
