"""What a tool is: its arguments, what it does, and how it is shown for approval."""

import json
from collections.abc import Callable
from dataclasses import dataclass, field
from threading import Lock
from typing import Any

from langchain_core.tools import BaseTool, StructuredTool
from pydantic import BaseModel, ConfigDict, model_validator
from sqlalchemy.orm import Session

from app.db import get_engine
from app.errors import Conflict, DomainError

ACTOR = "ai"

# Tool calls of one reply run in parallel threads. Two of them may change the same item.
_one_at_a_time = Lock()

Touched = set[tuple[str, int]]


class Args(BaseModel):
    """Small models fill unused arguments with null or "", so both mean "not given"."""

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="before")
    @classmethod
    def drop_empty(cls, values: Any) -> Any:
        if isinstance(values, dict):
            return {name: value for name, value in values.items() if value not in (None, "")}
        return values

    def given(self, *leave_out: str) -> dict[str, Any]:
        return self.model_dump(exclude_unset=True, exclude=set(leave_out))


@dataclass
class Preview:
    """A write as it will be shown, and what decides whether it needs approval."""

    verb: str  # "create", "edit" or "delete"
    kind: str  # "task", "event", "list", "reminder" or "plan"
    title: str
    fields: list[dict[str, Any]] = field(default_factory=list)
    note: str = ""
    # Existing items this edits. More than two in one request need approval.
    touches: Touched = field(default_factory=set, kw_only=True)
    # Always needs approval: deletes, new lists, and moving anything on the calendar.
    significant: bool = field(default=False, kw_only=True)
    # What happens to each task, for a change to several of them.
    lines: list[str] = field(default_factory=list, kw_only=True)


@dataclass(frozen=True)
class Action:
    name: str
    description: str
    args: type[Args]
    run: Callable[[Session, Any], dict[str, Any]]
    # Reads have no preview. A write without one could not be approved, so tests check for it.
    preview: Callable[[Session, Any], Preview] | None = None

    def tool(self) -> BaseTool:
        def call(**values: Any) -> str:
            with _one_at_a_time, Session(get_engine()) as session:
                try:
                    result = self.run(session, self.args(**values))
                except DomainError as error:
                    result = {"error": explain(error)}
            return json.dumps(result, ensure_ascii=False, default=str)

        return StructuredTool.from_function(
            call, name=self.name, description=self.description, args_schema=self.args
        )


def explain(error: DomainError) -> str:
    if isinstance(error, Conflict) and error.code == "open_subtasks":
        return (
            f"This task has {error.details['count']} unfinished subtasks. Ask the user whether "
            "to complete them too, then call again with complete_subtasks."
        )
    return error.message


def difference(before: dict[str, Any], after: dict[str, Any]) -> list[dict[str, Any]]:
    """The fields that change, in the form the Activity screen uses."""

    def plain(value: Any) -> Any:
        return value.isoformat() if hasattr(value, "isoformat") else value

    return [
        {"field": name, "before": plain(before[name]), "after": plain(value)}
        for name, value in after.items()
        if before[name] != value
    ]


def count(number: int, word: str) -> str:
    return f"{number} {word}{'' if number == 1 else 's'}"
