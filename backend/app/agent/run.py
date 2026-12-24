"""Runs the agent and turns what happens into AG-UI events.

The client only gets to say three things: a new message, an answer to the open question, or try
again. Everything else in its request is ignored, so it cannot rewrite the history or skip a step.
"""

import json
import logging
from collections.abc import AsyncIterator
from functools import cached_property
from typing import Any
from uuid import UUID, uuid4

from ag_ui.core import (
    AssistantMessage,
    BaseEvent,
    FunctionCall,
    Interrupt,
    Message,
    MessagesSnapshotEvent,
    RunAgentInput,
    RunErrorEvent,
    RunFinishedEvent,
    RunFinishedInterruptOutcome,
    RunStartedEvent,
    TextMessageContentEvent,
    TextMessageEndEvent,
    TextMessageStartEvent,
    ToolCall,
    ToolMessage,
    UserMessage,
)
from fastapi.concurrency import run_in_threadpool
from langchain_core import messages as lc
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command, StateSnapshot
from sqlalchemy.orm import Session

from app.agent.graph import build_agent
from app.agent.llm import describe_error
from app.config import Settings
from app.db import get_engine
from app.services import conversations

log = logging.getLogger(__name__)

STEP_LIMIT = 60  # graph steps, about 12 rounds of tool calls
MESSAGE_LIMIT = 4000  # characters
STOPPED = "I did not finish that request, and I have dropped it."


class Refused(Exception):
    """The request does not fit the state of the chat."""


def to_agui(messages: list[lc.AnyMessage]) -> list[Message]:
    result: list[Message] = []
    for message in messages:
        if isinstance(message, lc.HumanMessage):
            result.append(UserMessage(id=message.id, content=message.text))
        elif isinstance(message, lc.AIMessage):
            calls = [
                ToolCall(
                    id=call["id"],
                    function=FunctionCall(name=call["name"], arguments=json.dumps(call["args"])),
                )
                for call in message.tool_calls
            ]
            result.append(
                AssistantMessage(id=message.id, content=message.text, tool_calls=calls or None)
            )
        elif isinstance(message, lc.ToolMessage):
            result.append(
                ToolMessage(id=message.id, content=message.text, tool_call_id=message.tool_call_id)
            )
    return result


def open_interrupts(state: StateSnapshot) -> list[Interrupt]:
    return [
        Interrupt(id=item.id, reason=item.value["type"], metadata=item.value)
        for item in state.interrupts
    ]


def _unanswered(messages: list[lc.AnyMessage]) -> list[lc.ToolMessage]:
    """Answers for tool calls that were cut off, because models reject a chat without them."""
    answered = {m.tool_call_id for m in messages if isinstance(m, lc.ToolMessage)}
    note = json.dumps({"error": "Stopped before it finished. Check whether it was done."})
    return [
        lc.ToolMessage(note, tool_call_id=call["id"], name=call["name"])
        for message in messages
        if isinstance(message, lc.AIMessage)
        for call in message.tool_calls
        if call["id"] not in answered
    ]


class Assistant:
    def __init__(self, settings: Settings, checkpointer: BaseCheckpointSaver):
        self.settings = settings
        self.checkpointer = checkpointer
        self.running: set[UUID] = set()

    @cached_property
    def agent(self) -> CompiledStateGraph:
        # Built on first use: without a usable model, the rest of the app still starts.
        return build_agent(self.settings, self.checkpointer)

    @cached_property
    def reader(self) -> CompiledStateGraph:
        """The same graph without the real model, so saved chats open even when that is broken."""
        offline = self.settings.model_copy(update={"model": "fake:echo", "fallback_model": ""})
        return build_agent(offline, self.checkpointer)

    async def history(self, conversation_id: UUID) -> tuple[list[Message], list[Interrupt]]:
        state = await self.reader.aget_state({"configurable": {"thread_id": str(conversation_id)}})
        return to_agui(state.values.get("messages", [])), open_interrupts(state)

    async def run(self, conversation_id: UUID, body: RunAgentInput) -> AsyncIterator[BaseEvent]:
        thread_id = str(conversation_id)
        yield RunStartedEvent(thread_id=thread_id, run_id=body.run_id)
        if conversation_id in self.running:
            yield RunErrorEvent(message="This chat is still replying.", code="busy")
            return
        self.running.add(conversation_id)
        try:
            async for event in self._stream(conversation_id, body):
                yield event
        except Refused as error:
            yield RunErrorEvent(message=str(error), code="refused")
        except Exception as error:
            code, message = describe_error(error)
            # A known problem with the provider needs no stack trace.
            log.error("The assistant run failed (%s): %s", code, error, exc_info=code == "failed")
            yield RunErrorEvent(message=message, code=code)
        finally:
            self.running.discard(conversation_id)

    async def _stream(self, conversation_id: UUID, body: RunAgentInput) -> AsyncIterator[BaseEvent]:
        thread_id = str(conversation_id)
        props = body.forwarded_props if isinstance(body.forwarded_props, dict) else {}
        config: dict[str, Any] = {
            "configurable": {"thread_id": thread_id, "viewing": props.get("viewing")},
            "recursion_limit": STEP_LIMIT,
        }
        state = await self.agent.aget_state(config)
        text, start = self._start(state, body)
        await run_in_threadpool(self._touch, conversation_id, text)

        writing: str | None = None  # the id of the reply being streamed
        async for mode, data in self.agent.astream(
            start, config, stream_mode=["messages", "values"]
        ):
            if mode == "messages":
                chunk, _ = data
                if not isinstance(chunk, lc.AIMessageChunk) or not chunk.text or not chunk.id:
                    continue
                if writing != chunk.id:
                    if writing:
                        yield TextMessageEndEvent(message_id=writing)
                    writing = chunk.id
                    yield TextMessageStartEvent(message_id=writing, role="assistant")
                yield TextMessageContentEvent(message_id=writing, delta=chunk.text)
            else:
                if writing:
                    yield TextMessageEndEvent(message_id=writing)
                    writing = None
                # The saved messages replace whatever was streamed, so both always agree.
                yield MessagesSnapshotEvent(messages=to_agui(data["messages"]))

        interrupts = open_interrupts(await self.agent.aget_state(config))
        outcome = RunFinishedInterruptOutcome(interrupts=interrupts) if interrupts else None
        yield RunFinishedEvent(thread_id=thread_id, run_id=body.run_id, outcome=outcome)

    @staticmethod
    def _touch(conversation_id: UUID, text: str) -> None:
        with Session(get_engine()) as session:
            conversations.touch(session, conversation_id, text)

    @staticmethod
    def _start(state: StateSnapshot, body: RunAgentInput) -> tuple[str, Any]:
        """The new text, if any, and what to give the graph."""
        messages = state.values.get("messages", [])
        known = {message.id for message in messages}
        last = body.messages[-1] if body.messages else None
        text = ""
        if isinstance(last, UserMessage) and last.id not in known:
            text = last.content.strip() if isinstance(last.content, str) else ""
            if not text:
                raise Refused("Write a message first.")
        if len(text) > MESSAGE_LIMIT:
            raise Refused(f"That message is too long. The limit is {MESSAGE_LIMIT} characters.")

        if state.interrupts:
            pending = state.interrupts[0]
            answers = {entry.interrupt_id: entry.payload for entry in body.resume or []}
            if pending.id in answers:
                payload = answers[pending.id]
                return "", Command(resume=payload if isinstance(payload, dict) else {})
            if body.resume or not text:
                raise Refused("That question is no longer open. Reload the chat.")
            return text, Command(resume={"text": text})
        if body.resume:
            raise Refused("That question was already answered. Reload the chat.")
        if text:
            human = lc.HumanMessage(text, id=last.id or str(uuid4()))
            # Otherwise the model would still do what was stopped, together with the new request.
            closing = [lc.AIMessage(STOPPED)] if state.next else []
            return text, {"messages": [*_unanswered(messages), *closing, human]}
        if state.next:
            return "", None  # carry on where it failed
        raise Refused("There is nothing to try again.")
