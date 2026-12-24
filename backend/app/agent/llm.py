"""Model selection. The rest of the app never names a provider."""

from typing import Any

from langchain.agents.middleware import ModelFallbackMiddleware
from langchain.chat_models import init_chat_model
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage
from langchain_core.outputs import ChatGeneration, ChatResult

from app.config import Settings


class FakeModel(BaseChatModel):
    """Offline stand-in that repeats the last message. Phase 3 gives it tool calls."""

    @property
    def _llm_type(self) -> str:
        return "fake"

    def bind_tools(self, tools: Any, **kwargs: Any) -> "FakeModel":
        return self

    def _generate(self, messages: list[BaseMessage], *args: Any, **kwargs: Any) -> ChatResult:
        reply = AIMessage(content=messages[-1].text)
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
