"""Fail-closed LLM provider guard for isolated E2E tests.

This module must never be imported by the production application.
"""

from collections.abc import Callable
from dataclasses import dataclass
from threading import RLock
from typing import Any


class UnexpectedLLMRequest(RuntimeError):
    """Raised when no deterministic response is configured."""


@dataclass(frozen=True)
class ResponseRule:
    name: str
    predicate: Callable[[str, str], bool]
    responder: Callable[[str, str], str]


class DeterministicLLM:
    """Thread-safe registry of explicit deterministic responses."""

    def __init__(self) -> None:
        self._rules: list[ResponseRule] = []
        self._calls: list[str] = []
        self._lock = RLock()

    def register(self, rule: ResponseRule) -> None:
        with self._lock:
            if any(item.name == rule.name for item in self._rules):
                raise ValueError("Duplicate deterministic response rule.")

            self._rules.append(rule)

    def chat(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.2,
    ) -> str:
        del temperature

        with self._lock:
            matches = [
                rule
                for rule in self._rules
                if rule.predicate(system_prompt, user_prompt)
            ]

            if len(matches) != 1:
                self._calls.append("rejected")

                raise UnexpectedLLMRequest(
                    "Expected exactly one deterministic LLM response."
                )

            rule = matches[0]
            self._calls.append(rule.name)

            result = rule.responder(system_prompt, user_prompt)

            if not isinstance(result, str) or not result.strip():
                raise UnexpectedLLMRequest(
                    "Invalid deterministic LLM response."
                )

            return result

    def call_history(self) -> tuple[str, ...]:
        with self._lock:
            return tuple(self._calls)


class BlockedProvider:
    """Reject unconfigured provider access."""

    def __getattr__(self, name: str) -> Any:
        raise UnexpectedLLMRequest(
            "Unconfigured external LLM provider access blocked."
        )

    def __call__(self, *args: Any, **kwargs: Any) -> Any:
        raise UnexpectedLLMRequest(
            "Unconfigured external LLM provider invocation blocked."
        )


def self_test() -> None:
    provider = DeterministicLLM()

    provider.register(
        ResponseRule(
            name="routing",
            predicate=lambda system, user: (
                system == "test-router"
                and user == "test-question"
            ),
            responder=lambda system, user: "sql",
        )
    )

    assert provider.chat("test-router", "test-question") == "sql"
    print("PASS: Configured deterministic response")

    assert provider.chat("test-router", "test-question") == "sql"
    print("PASS: Repeatable deterministic response")

    try:
        provider.chat("unknown", "unknown")
    except UnexpectedLLMRequest:
        print("PASS: Unexpected request rejected")
    else:
        raise AssertionError("Unexpected request was accepted.")

    try:
        provider.register(
            ResponseRule(
                name="routing",
                predicate=lambda system, user: True,
                responder=lambda system, user: "document",
            )
        )
    except ValueError:
        print("PASS: Duplicate rule rejected")
    else:
        raise AssertionError("Duplicate rule was accepted.")

    provider.register(
        ResponseRule(
            name="ambiguous",
            predicate=lambda system, user: True,
            responder=lambda system, user: "document",
        )
    )

    try:
        provider.chat("test-router", "test-question")
    except UnexpectedLLMRequest:
        print("PASS: Ambiguous response rejected")
    else:
        raise AssertionError("Ambiguous request was accepted.")

    assert provider.call_history() == (
        "routing",
        "routing",
        "rejected",
        "rejected",
    )

    print("PASS: Sanitized call history verified")

    blocked = BlockedProvider()

    try:
        blocked.chat
    except UnexpectedLLMRequest:
        print("PASS: Unconfigured provider access rejected")
    else:
        raise AssertionError("Provider access was accepted.")

    try:
        blocked()
    except UnexpectedLLMRequest:
        print("PASS: Unconfigured provider invocation rejected")
    else:
        raise AssertionError("Provider invocation was accepted.")

    print("LLM GUARD: 8/8 CHECKS PASSED")


if __name__ == "__main__":
    self_test()