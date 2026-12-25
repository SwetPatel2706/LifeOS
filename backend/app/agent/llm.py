"""Model selection. The rest of the app never names a provider."""

import json
import re
from collections.abc import Awaitable, Callable, Iterator
from typing import Any
from uuid import uuid4

from langchain.agents.middleware import (
    AgentMiddleware,
    ModelFallbackMiddleware,
    ModelRequest,
    ModelResponse,
)
from langchain.chat_models import init_chat_model
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult

from app.config import Settings

# Small local models are steadier without randomness, and much faster without "thinking".
# The default Ollama context is too short for the tools plus a conversation.
OLLAMA = {"temperature": 0, "reasoning": False, "num_ctx": 16384}


class FakeModel(BaseChatModel):
    """Offline stand-in, for tests and for working without a model.

    Lines such as `call create_task {"title": "Milk"}` become tool calls, all in one reply.
    `call` lines after a `then` line follow in the next reply. `fail <text>` raises an error.
    Anything else is repeated back.
    """

    @property
    def _llm_type(self) -> str:
        return "fake"

    def bind_tools(self, tools: Any, **kwargs: Any) -> "FakeModel":
        return self

    def _generate(self, messages: list[BaseMessage], *args: Any, **kwargs: Any) -> ChatResult:
        reply = self._reply(messages)
        return ChatResult(generations=[ChatGeneration(message=reply)])

    def _stream(
        self, messages: list[BaseMessage], *args: Any, **kwargs: Any
    ) -> Iterator[ChatGenerationChunk]:
        reply = self._reply(messages)
        for word in re.findall(r"\S+\s*", reply.text):
            yield ChatGenerationChunk(message=AIMessageChunk(content=word))
        calls = [
            {"name": c["name"], "args": json.dumps(c["args"]), "id": c["id"], "index": index}
            for index, c in enumerate(reply.tool_calls)
        ]
        yield ChatGenerationChunk(message=AIMessageChunk(content="", tool_call_chunks=calls))

    def _reply(self, messages: list[BaseMessage]) -> AIMessage:
        asked = max(i for i, message in enumerate(messages) if message.type == "human")
        text = messages[asked].text
        if text.startswith("fail "):
            raise RuntimeError(text.removeprefix("fail "))
        steps = [
            [line.split(" ", 2)[1:] for line in step.splitlines() if line.startswith("call ")]
            for step in text.split("\nthen\n")
        ]
        replied = sum(message.type == "ai" for message in messages[asked:])
        if replied < len(steps) and steps[replied]:
            calls = [
                {"name": name, "args": json.loads(args), "id": f"call_{uuid4().hex}"}
                for name, args in steps[replied]
            ]
            return AIMessage(content="", tool_calls=calls)
        return AIMessage(content="Done." if isinstance(messages[-1], ToolMessage) else text)


def build_model(spec: str, api_key: str = "") -> BaseChatModel:
    if spec.startswith("fake:"):
        return FakeModel()
    kwargs: dict[str, Any] = {"api_key": api_key} if api_key else {}
    if spec.startswith("ollama:"):
        kwargs = OLLAMA
    return init_chat_model(spec, **kwargs)


class RetryBrokenCall(AgentMiddleware):
    """Asks again when a local model wrote a tool call that Ollama cannot read.

    Without randomness it would write the same again, so the new attempts have a little.
    """

    ATTEMPTS = 2

    async def awrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], Awaitable[ModelResponse]],
    ) -> ModelResponse:
        attempt = request
        for seed in range(1, self.ATTEMPTS + 1):
            try:
                return await handler(attempt)
            except Exception as error:
                if "xml syntax error" not in str(error).lower():
                    raise
                other = request.model.model_copy(update={"temperature": 0.5, "seed": seed})
                attempt = request.override(model=other)
        return await handler(attempt)


def build_middleware(settings: Settings) -> list[AgentMiddleware]:
    # The last one is closest to the model, so it tries again before the fallback takes over.
    if not settings.fallback_model:
        return [RetryBrokenCall()]
    fallback = build_model(settings.fallback_model, settings.fallback_api_key)
    return [ModelFallbackMiddleware(fallback), RetryBrokenCall()]


def describe_error(error: Exception) -> tuple[str, str]:
    """A code for the screen, and a message that says what to do."""
    text = f"{type(error).__name__} {error}".lower()

    def has(*words: str) -> bool:
        return any(word in text for word in words)

    if has("resource_exhausted", "429", "rate limit", "quota"):
        return "rate_limited", "The model is rate limited. Wait a minute, then try again."
    if has("permission_denied", "unauthenticated", "api key", "api_key", " 401", " 403"):
        return "key_refused", "The model provider refused the API key. Check .env."
    if has("try pulling", "not found (status code: 404)"):
        return "model_missing", "The local model is not installed. Run: ollama pull <model name>"
    if has("connecterror", "connection refused", "connection attempts failed", "failed to connect"):
        return "model_offline", "The model cannot be reached. If it is local, start Ollama."
    if has("recursion"):
        return "too_long", "That took too many steps, so it was stopped. Try a smaller request."
    return "failed", "The assistant could not reply. Please try again."
