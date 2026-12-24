from collections.abc import Awaitable, Callable
from typing import Any

from fastapi.concurrency import run_in_threadpool
from langchain.agents import create_agent
from langchain.agents.middleware import AgentMiddleware, ModelRequest, ModelResponse
from langchain_core.messages import AnyMessage, HumanMessage, SystemMessage
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.config import get_config
from langgraph.graph.state import CompiledStateGraph
from sqlalchemy.orm import Session

from app.agent.graph.approval import Approve, Review
from app.agent.llm import build_middleware, build_model
from app.agent.prompts import system_prompt
from app.agent.tools import all_tools
from app.config import Settings
from app.db import get_engine

# How much of a long chat the model sees, in messages from the user.
REMEMBERED_REQUESTS = 8


def recent(messages: list[AnyMessage]) -> list[AnyMessage]:
    starts = [i for i, message in enumerate(messages) if isinstance(message, HumanMessage)]
    return (
        messages[starts[-REMEMBERED_REQUESTS] :] if len(starts) > REMEMBERED_REQUESTS else messages
    )


def _prompt(viewing: dict[str, Any] | None) -> str:
    with Session(get_engine()) as session:
        return system_prompt(session, viewing)


class Context(AgentMiddleware):
    """Gives the model today's date, the lists, the page on screen and the recent messages."""

    async def awrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], Awaitable[ModelResponse]],
    ) -> ModelResponse:
        viewing = get_config()["configurable"].get("viewing")
        prompt = await run_in_threadpool(_prompt, viewing)
        return await handler(
            request.override(
                system_message=SystemMessage(prompt), messages=recent(request.messages)
            )
        )


def build_agent(settings: Settings, checkpointer: BaseCheckpointSaver) -> CompiledStateGraph:
    return create_agent(
        model=build_model(settings.model),
        tools=all_tools(),
        # After the model, the last one runs first: Review decides, then Approve pauses.
        middleware=[Context(), *build_middleware(settings), Approve(), Review()],
        checkpointer=checkpointer,
    )
