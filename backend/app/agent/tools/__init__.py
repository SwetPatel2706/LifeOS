"""Everything the assistant can do. Tools call the same services as the REST API."""

import json
from typing import Annotated

from langchain_core.tools import BaseTool, tool
from langgraph.types import interrupt
from pydantic import Field

from app.agent.tools import events, lists, plans, reminders, tasks
from app.agent.tools.base import Action

ACTIONS: dict[str, Action] = {
    action.name: action
    for module in (tasks, lists, events, reminders, plans)
    for action in module.ACTIONS
}

ASK_USER = "ask_user"


@tool(ASK_USER)
def ask_user(
    question: str,
    choices: Annotated[list[str], Field(min_length=2, max_length=5)],
) -> str:
    """Ask one short question, only when the answer changes what you do. Offer 2 to 5 choices."""
    answer = interrupt({"type": "question", "question": question, "choices": choices})
    return json.dumps({"answer": answer.get("text", "")}, ensure_ascii=False)


def all_tools() -> list[BaseTool]:
    return [action.tool() for action in ACTIONS.values()] + [ask_user]
