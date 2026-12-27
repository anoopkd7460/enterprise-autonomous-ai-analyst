"""Deterministic LangChain tool selection for isolated E2E tests."""

from collections.abc import Sequence
from copy import deepcopy
from dataclasses import dataclass
from typing import Any

from langchain_core.messages import AIMessage

from llm_guard import UnexpectedLLMRequest


@dataclass(frozen=True)
class ToolSelection:
    question: str
    tool_name: str
    arguments: dict[str, Any]


class DeterministicChatModel:
    """Minimal test substitute for the application's ChatGroq model."""

    def __init__(
        self,
        selections: Sequence[ToolSelection],
        *,
        bound_tools: frozenset[str] | None = None,
    ) -> None:

        self._selections = deepcopy(tuple(selections))
        self._bound_tools = bound_tools

        questions = [
            selection.question
            for selection in self._selections
        ]

        if len(questions) != len(set(questions)):
            raise ValueError(
                "Duplicate deterministic tool-selection question."
            )

    def bind_tools(
        self,
        tools: Sequence[Any],
        **kwargs: Any,
    ) -> "DeterministicChatModel":

        if kwargs:
            raise UnexpectedLLMRequest(
                "Unsupported tool-binding options."
            )

        names = [
            getattr(tool, "name", None)
            for tool in tools
        ]

        if not names or any(
            not isinstance(name, str) or not name.strip()
            for name in names
        ):
            raise UnexpectedLLMRequest(
                "Invalid analytical tool definitions."
            )

        if len(names) != len(set(names)):
            raise UnexpectedLLMRequest(
                "Duplicate analytical tool names."
            )

        return DeterministicChatModel(
            self._selections,
            bound_tools=frozenset(names),
        )

    def invoke(
        self,
        messages: Sequence[tuple[str, str]],
        **kwargs: Any,
    ) -> AIMessage:

        if kwargs:
            raise UnexpectedLLMRequest(
                "Unsupported model invocation options."
            )

        if self._bound_tools is None:
            raise UnexpectedLLMRequest(
                "Analytical tools must be bound first."
            )

        if (
            not isinstance(messages, (list, tuple))
            or len(messages) != 2
            or any(
                not isinstance(message, (tuple, list))
                or len(message) != 2
                or not all(
                    isinstance(value, str)
                    for value in message
                )
                for message in messages
            )
        ):
            raise UnexpectedLLMRequest(
                "Unexpected analytical message format."
            )

        system_role, system_prompt = messages[0]
        user_role, user_prompt = messages[1]

        if (
            system_role != "system"
            or user_role != "user"
            or not system_prompt.strip()
        ):
            raise UnexpectedLLMRequest(
                "Unexpected analytical message roles."
            )

        if not user_prompt.startswith("Dataset columns:\n"):
            raise UnexpectedLLMRequest(
                "Dataset columns are missing."
            )

        if "\n\nDataset profile:\n" not in user_prompt:
            raise UnexpectedLLMRequest(
                "Dataset profile is missing."
            )

        marker = "\n\nUser question:\n"

        if user_prompt.count(marker) != 1:
            raise UnexpectedLLMRequest(
                "Unexpected question format."
            )

        question = user_prompt.split(marker, 1)[1].strip()

        matches = [
            selection
            for selection in self._selections
            if selection.question == question
        ]

        if len(matches) != 1:
            raise UnexpectedLLMRequest(
                "Unconfigured analytical question."
            )

        selection = matches[0]

        if selection.tool_name not in self._bound_tools:
            raise UnexpectedLLMRequest(
                "Requested analytical tool is unavailable."
            )

        return AIMessage(
            content="",
            tool_calls=[
                {
                    "name": selection.tool_name,
                    "args": deepcopy(selection.arguments),
                    "id": "e2e-tool-call-001",
                    "type": "tool_call",
                }
            ],
        )


def expect_rejection(action, description: str) -> None:

    try:
        action()
    except UnexpectedLLMRequest:
        print(f"PASS: {description}")
    else:
        raise AssertionError(
            f"Expected rejection: {description}"
        )


def self_test() -> None:

    from langchain_core.tools import StructuredTool

    def calculate_total(values: list[int]) -> int:
        """Calculate the sum of the supplied integers."""
        return sum(values)

    tool = StructuredTool.from_function(
        func=calculate_total,
        name="fixture_total_tool",
    )

    question = "Calculate the fixture total."

    selection = ToolSelection(
        question=question,
        tool_name=tool.name,
        arguments={"values": [10, 20, 30]},
    )

    model = DeterministicChatModel([selection])

    messages = [
        ("system", "Select an analytical tool."),
        (
            "user",
            "Dataset columns:\n['values']\n\n"
            "Dataset profile:\n{'rows': 3}\n\n"
            f"User question:\n{question}",
        ),
    ]

    bound = model.bind_tools([tool])

    response = bound.invoke(messages)

    assert isinstance(response, AIMessage)
    print("PASS: Real LangChain AIMessage returned")

    assert len(response.tool_calls) == 1
    assert response.tool_calls[0]["name"] == tool.name
    assert response.tool_calls[0]["args"] == {
        "values": [10, 20, 30]
    }

    print("PASS: Structured tool selection verified")

    result = tool.invoke(
        response.tool_calls[0]["args"]
    )

    assert result == 60
    print("PASS: Real analytical tool executed")

    assert (
        bound.invoke(messages).tool_calls
        == response.tool_calls
    )

    print("PASS: Deterministic tool selection")

    response.tool_calls[0]["args"]["values"].append(999)

    assert bound.invoke(messages).tool_calls[0]["args"] == {
        "values": [10, 20, 30]
    }

    print("PASS: Response mutation isolation")

    expect_rejection(
        lambda: model.invoke(messages),
        "Unbound model invocation rejected",
    )

    expect_rejection(
        lambda: bound.invoke([
            messages[0],
            (
                "user",
                messages[1][1].replace(
                    question,
                    "Unknown question",
                ),
            ),
        ]),
        "Unconfigured question rejected",
    )

    unavailable = DeterministicChatModel([
        ToolSelection(
            question=question,
            tool_name="missing_tool",
            arguments={},
        )
    ]).bind_tools([tool])

    expect_rejection(
        lambda: unavailable.invoke(messages),
        "Unavailable tool rejected",
    )

    expect_rejection(
        lambda: bound.invoke([
            ("user", messages[0][1]),
            messages[1],
        ]),
        "Invalid message roles rejected",
    )

    expect_rejection(
        lambda: bound.invoke([
            messages[0],
            ("user", question),
        ]),
        "Missing dataset context rejected",
    )

    expect_rejection(
        lambda: model.bind_tools([tool, tool]),
        "Duplicate bound tools rejected",
    )

    try:
        DeterministicChatModel([
            selection,
            selection,
        ])
    except ValueError:
        print("PASS: Duplicate question rejected")
    else:
        raise AssertionError(
            "Duplicate question was accepted."
        )

    print("LANGCHAIN SUBSTITUTE: 12/12 CHECKS PASSED")


if __name__ == "__main__":
    self_test()