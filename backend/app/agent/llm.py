"""Model selection. The rest of the app never names a provider."""

from typing import Any

from langchain.agents.middleware import ModelFallbackMiddleware
from langchain.chat_models import init_chat_model
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult

from app.config import Settings


class FakeModel(BaseChatModel):
    """Offline stand-in: asks to save the last message as a note, then reports the result."""

    @property
    def _llm_type(self) -> str:
        return "fake"

    def bind_tools(self, tools: Any, **kwargs: Any) -> "FakeModel":
        return self

    def _generate(self, messages: list[BaseMessage], *args: Any, **kwargs: Any) -> ChatResult:
        last = messages[-1]
        if isinstance(last, ToolMessage):
            reply = AIMessage(content=last.text)
        else:
            call = {"name": "add_note", "args": {"title": last.text}, "id": f"call_{len(messages)}"}
            reply = AIMessage(content="", tool_calls=[call])
        return ChatResult(generations=[ChatGeneration(message=reply)])


def build_model(spec: str, api_key: str = "") -> BaseChatModel:
    if spec.startswith("fake:"):
        return FakeModel()
    kwargs = {"api_key": api_key} if api_key else {}
    return init_chat_model(spec, **kwargs)


def build_middleware(settings: Settings) -> list[ModelFallbackMiddleware]:
    if not settings.fallback_model:
        return []
    fallback = build_model(settings.fallback_model, settings.fallback_api_key)
    return [ModelFallbackMiddleware(fallback)]
