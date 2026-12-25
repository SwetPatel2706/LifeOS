"""A tool call that Ollama cannot read is asked for again."""

import asyncio

import pytest
from langchain.agents.middleware import ModelRequest
from langchain_ollama import ChatOllama

from app.agent.llm import RetryBrokenCall

BROKEN = "XML syntax error on line 3: element <function> closed by </parameter>"


def ask(failures: list[str]) -> list[float]:
    """The temperature of each attempt. The first ones fail."""
    seen: list[float] = []

    async def handler(request):
        seen.append(request.model.temperature)
        if len(seen) <= len(failures):
            raise RuntimeError(failures[len(seen) - 1])
        return "ok"

    request = ModelRequest(model=ChatOllama(model="x", temperature=0), messages=[])
    assert asyncio.run(RetryBrokenCall().awrap_model_call(request, handler)) == "ok"
    return seen


def test_a_broken_call_is_asked_for_again_with_some_randomness():
    assert ask([]) == [0]
    assert ask([BROKEN, BROKEN]) == [0, 0.5, 0.5]


def test_it_gives_up_in_the_end_and_leaves_other_errors_alone():
    with pytest.raises(RuntimeError):
        ask([BROKEN] * 3)
    with pytest.raises(RuntimeError):
        ask(["connection refused"])
