"""Standalone Phase 16 runner. Never import the patched runtime into a server."""
import argparse
from contextlib import ExitStack, closing
import json
import math
import os
from pathlib import Path
import re
import sqlite3
from time import perf_counter
from types import SimpleNamespace
from unittest.mock import patch

import pandas as pd

from scripts.benchmark_metrics import RequestPacer, RetryStats
from scripts.benchmark_cases import CASES, DOCUMENTS, REPLIES

SAMPLE = Path(__file__).resolve().parents[1] / "data/sample/enterprise_sales_test.csv"
TABLES = frozenset({"public.sales"})


def score(case, result, observed):
    answer = re.sub(r"(?<=\d),(?=\d{3}\b)", "", result.get("final_answer", "").lower())
    checks = {"routing": result.get("route") == case.route,
              "answer": all(re.search(rf"\b{re.escape(fact)}\b", answer)
                            for fact in case.facts)}
    if case.sql_value is not None:
        checks["sql"] = bool(observed.get("scalar") == case.sql_value)
    if case.evidence:
        checks["retrieval_at_1"] = observed.get("first") == case.evidence
    if case.statistic:
        key, expected = case.statistic
        analysis = (result.get("analytics_result") or {}).get("analysis", {})
        checks["analytics"] = analysis.get("summary_statistics_tool", {}).get(key) == expected
    checks["task"] = all(checks.values())
    return checks


def usage_report(usage, rates):
    if not usage or any(i is None or o is None for i, o in usage):
        return None
    inputs, outputs = map(sum, zip(*usage))
    cost = None if rates is None else (inputs * rates[0] + outputs * rates[1]) / 1e6
    return {"input_tokens": inputs, "output_tokens": outputs, "estimated_usd": cost}


def execute(query, allowed, frame):
    from app.security.sql_policy import validate_sql_query

    if allowed != TABLES:
        raise PermissionError("Unexpected scope")
    validate_sql_query(query, TABLES)
    with closing(sqlite3.connect(":memory:")) as db:
        db.execute("ATTACH DATABASE ':memory:' AS public")
        db.execute("CREATE TABLE public.sales(region TEXT, product TEXT, quarter TEXT, units_sold INTEGER, revenue INTEGER)")
        db.executemany("INSERT INTO public.sales VALUES (?,?,?,?,?)",
                       frame.itertuples(index=False, name=None))
        db.execute("PRAGMA query_only=ON")
        db.set_progress_handler(lambda: 1, 200_000)
        cursor = db.execute(query)
        rows = cursor.fetchmany(101)
        if len(rows) > 100:
            raise ValueError("Benchmark row limit")
        return pd.DataFrame(rows, columns=[c[0] for c in cursor.description])


def run_case(case, frame, retriever, live, rates, pacer):
    from app.agents import data_analyst_agent as analyst, document_agent as doc, sql_agent as sql
    from app.llm import client
    from app.workflows import graph

    observed, usage = {}, []
    attempts = []
    retries = RetryStats()
    initial_wait = pacer.wait
    replies = iter(REPLIES[case.key])
    create = client.client.chat.completions.create
    get_model = analyst.get_chat_model

    def complete(**kwargs):
        if not live:
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=next(replies)))])
        usage.append((None, None))
        pacer.before_request()
        response = create(**kwargs)
        if response.usage:
            usage[-1] = (response.usage.prompt_tokens, response.usage.completion_tokens)
        return response

    def bind(tools):
        def invoke(messages):
            if live:
                usage.append((None, None))
                pacer.before_request()
                response = get_model().bind_tools(tools).invoke(messages)
                counts = response.usage_metadata or {}
                usage[-1] = (counts.get("input_tokens"), counts.get("output_tokens"))
                return response
            column = {"maximum": "revenue", "median": "units_sold"}[case.key]
            return SimpleNamespace(tool_calls=[{"name": "summary_statistics_tool",
                                                "args": {"column": column}}])
        return SimpleNamespace(invoke=invoke)

    def query(statement, allowed):
        attempt = {"query": statement[:2000], "expected": case.sql_value}
        attempts.append(attempt)
        try:
            data = execute(statement, allowed, frame)
        except Exception as exc:
            attempt["error"] = type(exc).__name__
            raise
        attempt.update(shape=list(data.shape), columns=list(data.columns),
                       preview=json.loads(data.iloc[:3, :5].to_json(orient="values")))
        attempt["status"] = "unexpected_shape"
        if data.shape == (1, 1):
            observed["scalar"] = data.iat[0, 0]
            attempt["status"] = "match" if observed["scalar"] == case.sql_value else "wrong_value"
        return data

    def retrieve(question, *, top_k, allowed_document_ids):
        if allowed_document_ids != frozenset(DOCUMENTS):
            raise PermissionError("Unexpected document scope")
        hits = retriever.retrieve(question, top_k=min(1, top_k))
        if hits:
            observed["first"] = hits[0].chunk_id
        return [h.text for h in hits], hits

    result, error = {}, None
    with ExitStack() as stack:
        stack.enter_context(patch.dict(os.environ, ADVANCED_WORKFLOW_ENABLED="false"))
        stack.enter_context(patch.object(client.client.chat.completions, "create", complete))
        stack.enter_context(patch.object(analyst, "get_chat_model",
                                         lambda: SimpleNamespace(bind_tools=bind)))
        stack.enter_context(patch.object(sql, "get_authorized_schema",
                                         return_value="public.sales(region TEXT, product TEXT, quarter TEXT, units_sold INTEGER, revenue INTEGER)"))
        stack.enter_context(patch.object(sql, "execute_authorized_sql", query))
        stack.enter_context(patch.object(doc, "_retrieve_with_sources", retrieve))
        if live:
            stack.enter_context(retries.capture())
        start = perf_counter()
        try:
            result = graph.analyze_with_details(
                case.question, dataframe=frame.copy() if case.statistic else None,
                allowed_tables=TABLES, allowed_document_ids=frozenset(DOCUMENTS))
        except Exception as exc:
            error = type(exc).__name__
        elapsed = (perf_counter() - start) * 1000
    checks = score(case, result, observed)
    return {"id": case.key, "expected": case.route, "actual": result.get("route"),
            "checks": checks, "error": error, "ms": round(elapsed, 3),
            "sql_attempts": attempts, "first_chunk": observed.get("first"),
            "retries": retries.count, "http_429": retries.limited,
            "scheduled_retry_ms": round(retries.seconds * 1000, 3),
            "pacing_ms": round((pacer.wait - initial_wait) * 1000, 3),
            "usage": usage_report(usage, rates) if live else None}


def summarize(rows):
    times = sorted(row["ms"] for row in rows)
    metrics = {}
    for key in sorted({k for row in rows for k in row["checks"]}):
        values = [row["checks"][key] for row in rows if key in row["checks"]]
        metrics[key] = {"passed": sum(values), "total": len(values),
                        "accuracy": round(sum(values) / len(values), 4)}
    totals = {}
    for key in ("input_tokens", "output_tokens", "estimated_usd"):
        values = [(row["usage"] or {}).get(key) for row in rows]
        totals[key] = None if None in values else sum(values)
    counters = {k: sum(r.get(k, 0) for r in rows)
                for k in ("retries", "http_429", "scheduled_retry_ms", "pacing_ms")}
    return {"metrics": metrics, "usage": totals, "requests": counters,
            "latency_ms": {f"p{p}": times[math.ceil(len(times) * p / 100) - 1]
                           for p in (50, 95)}}


def benchmark(live=False, rates=None, interval=0, case_id=None):
    from app.core.config import settings
    from app.rag.bm25_retriever import BM25Retriever, RetrievedChunk

    frame = pd.read_csv(SAMPLE)
    retriever = BM25Retriever([RetrievedChunk(k, v, "fixture") for k, v in DOCUMENTS.items()])
    pacer = RequestPacer(interval)
    if live and rates is None and settings.LLM_MODEL == "openai/gpt-oss-20b":
        rates = [0.17, 0.36]
    rows = [run_case(case, frame, retriever, live, rates, pacer)
            for case in CASES if case_id is None or case.key == case_id]
    return {"mode": "live" if live else "scripted", "model": settings.LLM_MODEL if live else None,
            "usd_per_million": rates, **summarize(rows), "cases": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="Send sample data to Groq and incur usage")
    parser.add_argument("--rates", nargs=2, type=float, metavar=("INPUT", "OUTPUT"))
    parser.add_argument("--output", type=Path, default=Path("benchmark.json"))
    parser.add_argument("--case", choices=[c.key for c in CASES])
    parser.add_argument("--interval", type=float, default=0, help="Minimum seconds between live calls")
    args = parser.parse_args()
    if not math.isfinite(args.interval) or args.interval < 0 or (args.interval and not args.live):
        parser.error("Use a nonnegative interval with --live")
    if args.rates and (not args.live or any(not math.isfinite(x) or x < 0 for x in args.rates)):
        parser.error("Rates require --live and finite nonnegative USD per million tokens")
    report = benchmark(args.live, args.rates, args.interval, args.case)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report["metrics"]))
    return int(any(not row["checks"]["task"] for row in report["cases"]))


if __name__ == "__main__":
    raise SystemExit(main())
