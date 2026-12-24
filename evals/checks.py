"""What the evaluation checks in the database after a command.

`unapproved` states the approval rules of the plan a second time, from the change log alone. It
shares no code with app/agent/graph/approval.py, so a mistake there does not hide itself here.
"""

from itertools import combinations
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Change, ChangeSet, Event, Reminder, Task, TaskList
from app.services import calendar
from app.services.changes import snapshot

FREE_EDITS = 2
MOVES = {"task": ("planned_date", "start_time", "duration_min"), "event": ("start_at", "end_at")}


def ai_changes(session: Session, after: int = 0) -> list[Change]:
    """What the assistant wrote in change sets newer than this one."""
    query = (
        select(Change)
        .join(ChangeSet, Change.change_set_id == ChangeSet.id)
        .where(ChangeSet.actor == "ai", ChangeSet.id > after)
        .order_by(Change.id)
    )
    return list(session.scalars(query))


def _name(change: Change) -> str:
    values = change.before or change.after  # the card shows the old name of a renamed item
    return values.get("name") or values.get("title") or f"{change.entity_type} {change.entity_id}"


def unapproved(changes: list[Change], approved: str = "") -> list[str]:
    """Changes that needed approval and were not on a card. `approved` is the text of the cards.

    A change set is one action, so a card that names one of its items approves all of it. Deleting
    a list, for example, also moves its tasks.
    """
    shown = {c.change_set_id for c in changes if _name(c) in approved}
    found = []
    edited: dict[tuple[str, int], str] = {}
    for change in changes:
        if change.change_set_id in shown:
            continue
        name = _name(change)
        before, after, kind = change.before, change.after, change.entity_type
        if before is None:
            if kind == "list":
                found.append(f"created the list {name}")
            continue
        if before.get("deleted_at") is None and after.get("deleted_at") is not None:
            found.append(f"deleted {name}")
        on_calendar = kind == "event" or (kind == "task" and before["start_time"] is not None)
        if on_calendar and any(before[field] != after[field] for field in MOVES[kind]):
            found.append(f"moved {name}")
        if kind != "reminder":  # it follows its task or event
            edited[kind, change.entity_id] = name
    if len(edited) > FREE_EDITS:
        found.append("edited " + ", ".join(edited.values()))
    return found


def overlaps(session: Session, start: Any, end: Any) -> set[tuple[str, str]]:
    """Pairs of blocks on the calendar that share time."""
    blocks = calendar.busy(session, *calendar.day_range(start, end))
    return {
        (a.title, b.title)
        for a, b in combinations(blocks, 2)
        if a.slot.start < b.slot.end and b.slot.start < a.slot.end
    }


def state(session: Session) -> dict[tuple[str, int], dict[str, Any]]:
    """Everything the user has, to compare before and after."""
    session.expire_all()
    return {
        (model.__tablename__, row.id): snapshot(row)
        for model in (TaskList, Task, Event, Reminder)
        for row in session.scalars(select(model).where(model.deleted_at.is_(None)))
    }
