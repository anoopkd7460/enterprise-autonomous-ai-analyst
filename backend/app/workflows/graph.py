"""
Planner: routes a question to the SQL Agent, the Document Agent, or both,
using LangGraph to define the workflow as a graph, then combines the
results into one final answer.
"""
import os
import re

from functools import lru_cache

from typing import Literal, TypedDict, NotRequired

from langgraph.graph import END, StateGraph

from app.agents.data_analyst_agent import analyze_dataset
from app.agents.document_agent import answer_question as doc_answer
from app.agents.sql_agent import answer_question as sql_answer
from app.llm.client import chat
from app.utils.logger import get_logger, log_execution_time


logger = get_logger(__name__)


def is_advanced_workflow_enabled() -> bool:
    """
    Check whether the advanced workflow is enabled.

    Disabled by default.
    """
    return os.getenv(
        "ADVANCED_WORKFLOW_ENABLED", "false"
    ).strip().lower() in {"true", "1", "yes"}


ROUTER_SYSTEM_PROMPT = """
You decide which data source is needed to answer a business question.

Available sources:

- "sql" -> questions about structured data stored in the SQL database,
  such as revenue, sales, units sold, profit, customer data,
  comparisons, and trends.

- "document" -> questions requiring information from business documents,
  reports, PDFs, policies, or other unstructured sources.

- "analytics" -> questions about a CSV or Excel dataset uploaded by the user,
  such as data profiling, statistics, patterns, top/bottom values,
  correlations, anomalies, trends, and business insights.

- "both" -> questions requiring both SQL data and document/context information.

Routing rules:

1. If the question clearly refers to the SQL database, choose "sql".
2. If the question clearly refers to uploaded CSV/Excel data, choose "analytics".
3. If the question requires information from reports/documents, choose "document".
4. If the question requires both SQL data and document context, choose "both".
5. Do not choose "analytics" unless an uploaded CSV/Excel dataset is available.

Reply with exactly one word:
sql, document, analytics, or both.
"""


class PlannerState(TypedDict):
    question: str
    route: str

    # Uploaded CSV/Excel data.
    dataframe: object | None

    sql_result: dict | None
    doc_result: dict | None
    analytics_result: dict | None
    final_answer: str
    allowed_tables: NotRequired[frozenset[str] | None]
    allowed_document_ids: NotRequired[frozenset[str] | None]


def route_question(state: PlannerState) -> PlannerState:
    """
    Determine which data source should handle the question.

    Routing considers:
    1. The user's question.
    2. Which data sources are actually available.
    3. Whether an uploaded dataset is available.

    The LLM remains responsible for semantic routing, while
    deterministic guards prevent an uploaded dataset from being
    ignored for questions that can clearly be answered from it.
    """

    question = state["question"]
    question_lower = question.lower()

    has_uploaded_dataset = (
        state.get("dataframe") is not None
    )

    metric_words = [
        "revenue",
        "sales",
        "units",
        "profit",
        "growth",
        "amount",
        "total",
        "average",
        "mean",
        "median",
        "maximum",
        "minimum",
        "highest",
        "lowest",
        "top",
        "bottom",
    ]

    reason_words = [
        "why",
        "reason",
        "cause",
        "root cause",
    ]

    analytics_words = [
        "dataset",
        "dataframe",
        "uploaded",
        "csv",
        "excel",
        "products",
        "columns",
        "correlation",
        "statistics",
        "statistical",
        "anomaly",
        "anomalies",
        "outlier",
        "outliers",
    ]

    document_words = [
        "report",
        "document",
        "pdf",
        "policy",
        "policies",
        "according to",
        "according to the report",
    ]

    has_metric = any(
        word in question_lower
        for word in metric_words
    )

    has_reason = any(
        word in question_lower
        for word in reason_words
    )

    has_analytics_signal = any(
        word in question_lower
        for word in analytics_words
    )

    has_document_signal = any(
        word in question_lower
        for word in document_words
    )

    # ---------------------------------------------------------
    # Uploaded dataset routing
    # ---------------------------------------------------------

    if has_uploaded_dataset:

        # Explicit document questions should still go
        # through the Document Agent.
        if has_document_signal and not has_metric:

            route = "document"

            logger.info(
                "Routed to document: document signal detected."
            )

        # Questions explicitly referring to the uploaded
        # dataset should use the Analytics Agent.
        elif has_analytics_signal:

            route = "analytics"

            logger.info(
                "Routed to analytics: uploaded dataset signal detected."
            )

        # Business metric questions can be answered directly
        # from the uploaded dataset.
        elif has_metric:

            route = "analytics"

            logger.info(
                "Routed to analytics: uploaded dataset available "
                "for business metric question."
            )

        else:

            # Let the LLM make the semantic decision for
            # questions that are not obviously analytical.
            routing_prompt = f"""
{ROUTER_SYSTEM_PROMPT}

IMPORTANT CONTEXT:

An uploaded CSV/Excel dataset IS available.

For this request, the Analytics Agent can directly analyze
the uploaded dataset using deterministic analytical tools.

Prefer "analytics" when the question can reasonably be
answered using the uploaded dataset.

Do NOT select "analytics" if the question specifically
requires information from a business document/report.

User question:
{question}
"""

            route = chat(
                routing_prompt,
                question,
            ).strip().lower()

    else:

        # -----------------------------------------------------
        # No uploaded dataset
        # -----------------------------------------------------

        if has_metric and has_reason:

            route = "both"

            logger.info(
                "Routed to both: metric + reason detected."
            )

        else:

            route = chat(
                ROUTER_SYSTEM_PROMPT,
                question,
            ).strip().lower()

    # ---------------------------------------------------------
    # Validate LLM output
    # ---------------------------------------------------------

    if route not in (
        "sql",
        "document",
        "analytics",
        "both",
    ):

        logger.warning(
            "Unexpected route '%s', defaulting to 'both'.",
            route,
        )

        route = "both"

    # ---------------------------------------------------------
    # Analytics requires an uploaded dataset
    # ---------------------------------------------------------

    if (
        route == "analytics"
        and not has_uploaded_dataset
    ):

        logger.warning(
            "Analytics route selected without uploaded "
            "dataset. Falling back to SQL."
        )

        route = "sql"

    logger.info(
        "Planner routing decision: %s",
        route,
    )

    state["route"] = route

    return state



def call_sql_agent(
    state: PlannerState,
) -> PlannerState:
    """Execute SQL analysis with request-specific permissions."""

    with log_execution_time(
        logger,
        "SQL Agent",
    ):
        allowed_tables = state.get("allowed_tables")

        if allowed_tables is None:
            result = sql_answer(
                state["question"]
            )
        else:
            result = sql_answer(
                state["question"],
                allowed_tables=allowed_tables,
            )

        state["sql_result"] = {
            "explanation": result.explanation,
            "sql_query": result.sql_query,
        }

        return state


def call_document_agent(
    state: PlannerState,
) -> PlannerState:
    """
    Execute the Document/RAG Agent.
    """

    with log_execution_time(
        logger,
        "Document Agent",
    ):

        result = doc_answer(
            state["question"],
            allowed_document_ids=state.get("allowed_document_ids"),
        )

        state["doc_result"] = {
            "answer": result.answer
        }

        return state


def call_data_analyst(
    state: PlannerState,
) -> PlannerState:
    """
    Run the Data Analyst Agent against
    the uploaded dataset.
    """

    with log_execution_time(
        logger,
        "Data Analyst Agent",
    ):

        dataframe = state.get("dataframe")

        if dataframe is None:

            logger.warning(
                "Analytics route selected but "
                "no dataset was provided."
            )

            state["analytics_result"] = {
                "error": (
                    "No CSV or Excel dataset "
                    "has been uploaded."
                )
            }

            return state

        result = analyze_dataset(
            dataframe,
            state["question"],
        )

        state["analytics_result"] = {
            "profile": result.profile,
            "analysis": result.analysis,
            "answer": result.answer,
            "chart": result.chart,
        }

        return state


def combine_answers(
    state: PlannerState,
) -> PlannerState:
    """
    Combine results from the selected agents.
    """

    with log_execution_time(
        logger,
        "Answer Combination",
    ):

        sql_part = state.get("sql_result")
        doc_part = state.get("doc_result")
        analytics_part = state.get(
            "analytics_result"
        )

        parts = []

        if sql_part:
            parts.append(
                f"SQL analysis:\n"
                f"{sql_part['explanation']}"
            )

        if doc_part:
            parts.append(
                f"Document analysis:\n"
                f"{doc_part['answer']}"
            )

        if analytics_part:

            if "error" in analytics_part:

                parts.append(
                    f"Analytics error:\n"
                    f"{analytics_part['error']}"
                )

            else:

                parts.append(
                    "Uploaded dataset analysis:\n"
                    f"{analytics_part['answer']}"
                )

        if not parts:

            state["final_answer"] = (
                "Could not generate an answer."
            )

            return state

        # If only one source produced a result,
        # return it directly without another LLM call.
        if len(parts) == 1:

            state["final_answer"] = (
                parts[0]
                .split("\n", 1)[-1]
            )

            return state

        prompt = (
            f"Question: {state['question']}\n\n"
            + "\n\n".join(parts)
            + """

Combine these findings into one clear,
evidence-based business answer.

Rules:
- Do not invent numbers.
- Do not contradict the supplied evidence.
- Merge overlapping findings.
- Clearly distinguish facts from interpretations.
- Keep the answer concise and business-friendly.
"""
        )

        state["final_answer"] = chat(
            "You are a senior business data analyst.",
            prompt,
        )

        return state


def decide_next(
    state: PlannerState,
) -> Literal[
    "sql",
    "document",
    "analytics",
    "both",
]:
    """
    Return the route selected by the planner.
    """

    return state["route"]


def build_graph():
    """
    Build and compile the LangGraph workflow.
    """

    graph = StateGraph(PlannerState)

    graph.add_node("router",route_question,)

    graph.add_node("sql_agent",call_sql_agent,)

    graph.add_node("document_agent",call_document_agent,)

    graph.add_node("data_analyst",call_data_analyst,)

    graph.add_node("combine",combine_answers,)

    graph.set_entry_point("router")

    graph.add_conditional_edges("router",decide_next,
        {
            "sql": "sql_agent",
            "document": "document_agent",
            "analytics": "data_analyst",
            "both": "sql_agent",
        },
    )

    # If the route is "both", execute SQL first
    # and then execute the Document Agent.
    graph.add_conditional_edges("sql_agent",
        lambda state: (
            "document_agent"
            if state["route"] == "both"
            else "combine"
        ),
        {
            "document_agent": "document_agent",
            "combine": "combine",
        },
    )

    graph.add_edge("document_agent","combine",)

    graph.add_edge("data_analyst","combine",)

    graph.add_edge("combine",END,)

    return graph.compile()


planner_graph = build_graph()


@lru_cache(maxsize=1)
def get_advanced_graph():
    """
    Compile the advanced workflow once per process.

    Lazy imports avoid circular-import problems because
    the adapters reuse functions from this V1 module.
    """
    from app.workflows.advanced_graph import (
        build_advanced_graph,
    )
    from app.workflows.agent_adapters import (
        get_agent_adapters,
    )

    return build_advanced_graph(get_agent_adapters())


def run_advanced_workflow(
    question: str,
    dataframe=None,
    allowed_tables: frozenset[str] | None = None,
    allowed_document_ids: frozenset[str] | None = None,
) -> dict:
    """
    Run the advanced workflow.

    Before executing agents, check whether an
    explicitly mentioned quarter lacks a year.
    """

    # Detect Q1, Q2, Q3, Q4, or named quarters.
    quarter_pattern = (
        r"\bq[1-4]\b"
        r"|\b(?:first|second|third|fourth)\s+quarter\b"
    )

    # Detect an explicit four-digit reporting year.
    year_pattern = r"\b(?:19|20)\d{2}\b"

    has_quarter = bool(
        re.search(quarter_pattern, question, re.IGNORECASE)
    )

    has_year = bool(
        re.search(year_pattern, question)
    )

    # Avoid inventing a year when none was supplied.
    if has_quarter and not has_year:
        logger.info(
            "Advanced workflow needs reporting-year clarification."
        )

        return {
            "question": question,
            "route": "",
            "dataframe": dataframe,
            "sql_result": None,
            "doc_result": None,
            "analytics_result": None,
            "completed_steps": [],
            "failed_steps": [],
            "execution_count": 0,
            "final_answer": (
                "Which year should I use for this quarterly "
                "analysis? Please specify the reporting year, "
                "for example Q4 2024."
            ),
            "workflow_status": "needs_clarification",
        }

    initial_state = {
        "question": question,
        "route": "",
        "dataframe": dataframe,
        "sql_result": None,
        "doc_result": None,
        "analytics_result": None,
        "allowed_tables": allowed_tables,
        "allowed_document_ids": allowed_document_ids,
        "final_answer": "",
    }

    # Preserve the existing V1 routing rules.
    routed_state = route_question(initial_state)

    # Execute the advanced supervisor.
    return get_advanced_graph().invoke(routed_state)


def analyze_with_details(
    question: str,
    dataframe=None,
    allowed_tables: frozenset[str] | None = None,
    allowed_document_ids: frozenset[str] | None = None,
) -> dict:
    """
    Run the Planner workflow and return the complete result.

    This is used by API clients that need access to
    analytics metadata such as generated visualizations.

    Unlike answer_question(), this function does not use
    the response cache because the complete workflow result
    may contain non-cacheable objects such as Plotly figures.
    """
    if is_advanced_workflow_enabled():
        logger.info(
            "Advanced workflow enabled."
        )
        authorization = {}

        if allowed_tables is not None:
            authorization["allowed_tables"] = allowed_tables

        if allowed_document_ids is not None:
            authorization["allowed_document_ids"] = allowed_document_ids

        return run_advanced_workflow(
            question,
            dataframe=dataframe,
            **authorization,
        )

    logger.info("Running detailed analysis workflow.")

    result = planner_graph.invoke(
        {
            "question": question,
            "route": "",
            "dataframe": dataframe,
            "sql_result": None,
            "doc_result": None,
            "analytics_result": None,
            "allowed_tables": allowed_tables,
            "allowed_document_ids": allowed_document_ids,
            "final_answer": "",
        }
    )

    return result

def answer_question(
    question: str,
    dataframe=None,
    allowed_tables: frozenset[str] | None = None,
    allowed_document_ids: frozenset[str] | None = None,
) -> str:
    """Return an analysis using explicit authorization context."""

    from app.security.sql_policy import SQLPolicyError

    if allowed_tables is None:
        raise SQLPolicyError(
            "Authorization context is required"
        )

    result = analyze_with_details(
        question,
        dataframe=dataframe,
        allowed_tables=allowed_tables,
        allowed_document_ids=allowed_document_ids,
    )

    return result["final_answer"]
