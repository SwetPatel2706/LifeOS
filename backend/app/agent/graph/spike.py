from langchain.agents import create_agent
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph.state import CompiledStateGraph
from sqlalchemy.orm import Session, sessionmaker

from app.agent.llm import build_middleware, build_model
from app.agent.tools.spike import make_add_note
from app.config import Settings

SYSTEM_PROMPT = (
    "You are the LifeOS assistant. When the user asks you to note or remember something, "
    "call add_note once. Keep replies short."
)


def build_agent(
    settings: Settings, sessions: sessionmaker[Session], checkpointer: BaseCheckpointSaver
) -> CompiledStateGraph:
    return create_agent(
        model=build_model(settings.model),
        tools=[make_add_note(sessions)],
        system_prompt=SYSTEM_PROMPT,
        middleware=build_middleware(settings),
        checkpointer=checkpointer,
    )
