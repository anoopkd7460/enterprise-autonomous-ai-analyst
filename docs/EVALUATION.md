# Phase 16 evaluation and benchmarking

Run from backend with Python 3.12 and the project's requirements installed.
Use a standalone process because the runner temporarily replaces data and
model adapters. It leaves the API, prompts and production configuration alone.

## Repeatable regression check

In PowerShell, from a fresh shell with no production credentials, run

    $env:GROQ_API_KEY = "offline-placeholder"
    $env:BUSINESS_READER_PASSWORD = "offline-placeholder"
    python -m scripts.benchmark --output benchmark.json

The placeholders satisfy application imports. No database server or paid
completion is needed. CI runs this command with its existing isolated settings
and retains the scripted-benchmark JSON artifact for 14 days. Exit code 1
means at least one task failed. Inspect cases by ID and error class.

## What the seven questions test

| Metric | Reference | Cases |
| --- | --- | ---: |
| routing | Exact planner route including both | 7 |
| sql | One scalar from the executed query, compared to hand-checked CSV totals | 3 |
| retrieval_at_1 | First BM25 chunk ID matches the labeled source | 3 |
| analytics | Numeric value from the LangChain summary statistics tool | 2 |
| answer | Required numeric and word tokens appear in the final response | 7 |
| task | Every applicable check for a question passes | 7 |

The combined question contributes to both SQL and retrieval. Errors stay in
the denominator. The sample CSV has 16 rows, total revenue 1,349,000 and
465 North units. Maximum row revenue is 200,000 and median units are 115.
Four synthetic report excerpts isolate retrieval from user documents.

The standard LangGraph workflow runs the real agents. Scripted model replies
and tool selections make this a regression check. It cannot establish model
accuracy. The SQL policy runs before a read-only query against an in-memory
SQLite fixture with a public schema. PostgreSQL-specific syntax can fail.
Retrieval uses the project's BM25 implementation in isolation. This does
not measure dense retrieval, reranking or production authorization. For
hybrid diagnostics use the existing scripts.evaluate_rag separately.
Answer checks can miss contradictions and reject valid paraphrases.

## Optional live evaluation

Start a separate shell with the normal project configuration and a valid
Groq key. The following command sends only benchmark inputs, sample results
and prompts to the configured provider and may incur charges.

    python -m scripts.benchmark --live --output live.json

Supply --rates followed by two numeric prices in USD per million input and
output tokens to estimate cost for the selected model. Use prices for the
actual model and record the commit with the report. An estimate excludes
tiered discounts and any unreported provider charges. Missing rates leave
cost null. Missing usage leaves totals null to avoid partial totals. The
scripted run always reports null usage.

Latency is wall time per workflow invocation including fixture SQL setup,
tool execution and model calls, excluding imports and report writing.
Percentiles use nearest rank across all cases including failures. With seven
cases p95 equals the maximum. Compare runs under the same conditions and
inspect each failed case before drawing conclusions. No deployment is run.

## Diagnosing a combined task

    python -m scripts.benchmark --live --case combined --interval 6 --output combined.json

This runs only one question. Omit --case for the full suite. The interval
spaces application calls in seconds, including tool selection, across all
cases. It defaults to zero. SDK retries follow provider backoff independently.
Spacing can reduce bursts but cannot guarantee avoidance of token or request
limits. Wall time includes pacing_ms and retry delays. The requests totals
and individual cases count observed HTTP 429 events and SDK retry messages.
scheduled_retry_ms is the sum of announced delays, not measured sleep.
Log formats can change. Missing log events do not prove that no retry occurred.

Inspect sql_attempts for each generated statement (first 2,000 characters),
error type, result shape, expected scalar and up to three rows by five
columns. Only use this runner with the supplied public fixtures. A grouped
result fails unexpected_shape even if the narrative mentions the right
number. A wrong scalar fails wrong_value. The combined prompt asks for a
global total and a separate report explanation. Score them independently.

For openai/gpt-oss-20b live runs the default estimate uses the
[Groq model table](https://console.groq.com/docs/models) checked 2026-12-18
at USD 0.17 input and 0.36 output per million tokens. Override with --rates
for different pricing. Other models still require explicit prices. Estimates
do not establish billed charges or include unreported retry usage.
