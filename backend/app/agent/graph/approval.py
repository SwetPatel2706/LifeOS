"""The approval rules. They run between the model and the tools, so no tool call can skip them.

`Review` decides what needs approval and stores it. `Approve` then pauses for the user. They are
two steps because a paused step runs again when it resumes: deciding must not happen twice, or
data changed in the meantime could turn a rejected change into one that runs.
"""

import json
from collections.abc import Collection
from datetime import date
from typing import Any, NotRequired

from langchain.agents.middleware import AgentMiddleware, AgentState
from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, ToolMessage
from langgraph.types import interrupt
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.agent.graph.dates import correction, named_days, spelled, wrong_days
from app.agent.tools import ACTIONS, ASK_USER
from app.agent.tools.base import Preview, Touched, explain
from app.db import get_engine
from app.errors import DomainError
from app.models import UserSettings
from app.services import clock

# Edits of existing items that run without asking, counted over one whole request.
FREE_EDITS = 2


class ReviewState(AgentState):
    # {"items": previews to approve, by call id, "refused": errors, by call id}
    review: NotRequired[dict[str, Any] | None]
    # Existing items edited since the user's last message.
    edited: NotRequired[list[list[Any]]]
    # Dates that went back to the model once: tool, field and value. The same again is
    # for the user to decide.
    doubted: NotRequired[list[list[str]]]


def _open_calls(messages: list[AnyMessage]) -> list[dict[str, Any]]:
    last = messages[-1] if messages else None
    return list(last.tool_calls) if isinstance(last, AIMessage) else []


def _said(messages: list[AnyMessage]) -> str:
    """The user's last message, and the answers they gave since."""
    words: list[str] = []
    for message in reversed(messages):
        if isinstance(message, HumanMessage):
            return "\n".join([message.text, *words])
        if isinstance(message, ToolMessage) and message.name == ASK_USER:
            words.append(message.text)
    return "\n".join(words)


def _doubts(
    calls: list[dict[str, Any]], named: dict[date, str], before: list[list[str]]
) -> tuple[dict[str, str], set[str], list[list[str]]]:
    """Calls with a day the user did not name, by call id: errors for the first time, and the ones
    the model insists on. Then every date that was doubted so far."""
    errors: dict[str, str] = {}
    insisted: set[str] = set()
    doubted = list(before)
    for call in calls:
        wrong = wrong_days(call["args"], named)
        found = [[call["name"], name, value] for name, value in wrong.items()]
        if any(item not in before for item in found):
            errors[call["id"]] = correction(call["name"], wrong, named)
            doubted += found
        elif found:
            insisted.add(call["id"])
    return errors, insisted, doubted


def _problem(error: ValidationError) -> str:
    lines = [f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in error.errors()]
    return "Invalid arguments. " + "; ".join(lines)


def review(
    session: Session,
    calls: list[dict[str, Any]],
    edited: Touched,
    unsure: Collection[str] = (),
) -> tuple[dict[str, Preview], dict[str, str], Touched]:
    """Splits the calls into those to approve and those to refuse. The rest may run.

    `unsure` are ids of calls that need approval whatever they do."""
    ask_always = session.get_one(UserSettings, 1).ask_every_change
    previews: dict[str, Preview] = {}
    refused: dict[str, str] = {}
    asked = False
    for call in calls:
        if call["name"] == ASK_USER:
            if asked:
                refused[call["id"]] = "Ask one question at a time."
            asked = True
            continue
        action = ACTIONS.get(call["name"])
        if action is None:
            refused[call["id"]] = f"There is no tool named {call['name']}."
            continue
        try:
            args = action.args(**call["args"])
            if action.preview is not None:
                previews[call["id"]] = action.preview(session, args)
        except ValidationError as error:
            refused[call["id"]] = _problem(error)
        except DomainError as error:
            refused[call["id"]] = explain(error)

    touched = edited.union(*(preview.touches for preview in previews.values()))
    many = len(touched) > FREE_EDITS
    to_approve = {
        call_id: preview
        for call_id, preview in previews.items()
        if ask_always or call_id in unsure or preview.significant or (many and preview.touches)
    }
    return to_approve, refused, touched


class Review(AgentMiddleware):
    state_schema = ReviewState

    def before_agent(self, state: ReviewState, runtime: Any) -> dict[str, Any]:
        return {"review": None, "edited": [], "doubted": []}

    def after_model(self, state: ReviewState, runtime: Any) -> dict[str, Any] | None:
        calls = _open_calls(state["messages"])
        if not calls:
            return {"review": None}
        edited = {(kind, item_id) for kind, item_id in state.get("edited") or []}
        with Session(get_engine()) as session:
            named = named_days(_said(state["messages"]), clock.local_now(session).date())
            doubts, insisted, doubted = _doubts(calls, named, state.get("doubted") or [])
            sure = [call for call in calls if call["id"] not in doubts]
            to_approve, refused, touched = review(session, sure, edited, insisted)
        said = f"Check the date. In your message, {spelled(named)}."
        items = {
            call_id: {
                "verb": preview.verb,
                "kind": preview.kind,
                "title": preview.title,
                "fields": preview.fields,
                "note": f"{preview.note} {said}".strip() if call_id in insisted else preview.note,
                "lines": preview.lines,
            }
            for call_id, preview in to_approve.items()
        }
        return {
            "review": {"items": items, "refused": refused | doubts},
            "doubted": doubted,
            "edited": sorted([kind, item_id] for kind, item_id in touched),
        }


def _answer(call: dict[str, Any], content: dict[str, Any]) -> ToolMessage:
    return ToolMessage(
        json.dumps(content, ensure_ascii=False), tool_call_id=call["id"], name=call["name"]
    )


class Approve(AgentMiddleware):
    state_schema = ReviewState

    def after_model(self, state: ReviewState, runtime: Any) -> dict[str, Any] | None:
        found = state.get("review")
        calls = _open_calls(state["messages"])
        if not found or not calls:
            return None
        # A call with an answer already does not reach the tools.
        answers = [
            _answer(call, {"error": found["refused"][call["id"]]})
            for call in calls
            if call["id"] in found["refused"]
        ]
        if not found["items"]:
            return {"messages": answers} if answers else None

        decision = interrupt({"type": "approval", "items": list(found["items"].values())})
        decision = decision if isinstance(decision, dict) else {}
        if decision.get("approved") is True:
            return {"messages": answers} if answers else None

        text = str(decision.get("text") or "").strip()
        note = "The user did not approve this. Nothing was changed. Do not try it again."
        # A written reply replaces the whole request, so nothing else from it runs either.
        waiting = [call for call in calls if call["id"] not in found["refused"]]
        for call in waiting:
            if text or call["id"] in found["items"]:
                answers.append(_answer(call, {"rejected": note}))
        if text:
            return {
                "messages": [*answers, HumanMessage(text)],
                "review": None,
                "edited": [],
                "doubted": [],
            }
        return {"messages": answers}
