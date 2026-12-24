import pytest
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.agent.graph.spike import build_agent
from app.config import Settings
from app.models.base import Base
from app.services import spike_notes


@pytest.fixture
def sessions():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    return sessionmaker(engine, expire_on_commit=False)


def start(sessions):
    settings = Settings(model="fake:echo", fallback_model="")
    agent = build_agent(settings, sessions, InMemorySaver())
    config = {"configurable": {"thread_id": "t1"}}
    result = agent.invoke({"messages": [("user", "buy milk")]}, config)
    return agent, config, result


def test_pauses_before_writing(sessions):
    _, _, result = start(sessions)
    assert result["__interrupt__"][0].value == {"action": "add_note", "title": "buy milk"}
    assert spike_notes.list_notes(sessions) == []


def test_approval_writes_exactly_once(sessions):
    agent, config, _ = start(sessions)
    agent.invoke(Command(resume={"approved": True}), config)
    assert [note.title for note in spike_notes.list_notes(sessions)] == ["buy milk"]


@pytest.mark.parametrize("decision", [{"approved": False}, {"approved": "yes"}, "approve"])
def test_anything_but_explicit_approval_writes_nothing(sessions, decision):
    agent, config, _ = start(sessions)
    agent.invoke(Command(resume=decision), config)
    assert spike_notes.list_notes(sessions) == []
