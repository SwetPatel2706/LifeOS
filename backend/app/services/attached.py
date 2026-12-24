"""Reminders that follow their task or event. Used inside the write that changes the item."""

from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import select

from app.models import Event, Reminder, Task
from app.services import clock
from app.services.changes import Writer

Day = tuple[str, date, time | None]


def _open(writer: Writer, column, ids: list[int]) -> list[Reminder]:
    query = select(Reminder).where(
        column.in_(ids), Reminder.deleted_at.is_(None), Reminder.state != "done"
    )
    return list(writer.session.scalars(query))


def close(writer: Writer, task_ids: list[int]) -> None:
    """A finished task needs no reminder."""
    for reminder in _open(writer, Reminder.task_id, task_ids):
        writer.update(reminder, state="done")


def _day(task: Task, values: dict[str, Any]) -> Day | None:
    """The day a task is about: the one it is planned for, otherwise its deadline."""
    for day, moment in (("planned_date", "start_time"), ("due_date", "due_time")):
        if found := values.get(day, getattr(task, day)):
            return day, found, values.get(moment, getattr(task, moment))
    return None


def move_with_task(writer: Writer, task: Task, values: dict[str, Any]) -> None:
    """Call before the new values are written. The reminder moves by the same amount."""
    old, new = _day(task, {}), _day(task, values)
    if old is None or new is None or old[0] != new[0]:
        return
    shift = new[1] - old[1]
    # Only two clock times have an amount between them. Otherwise the reminder keeps its time.
    if old[2] is not None and new[2] is not None:
        shift = datetime.combine(new[1], new[2]) - datetime.combine(old[1], old[2])
    _shift(writer, _open(writer, Reminder.task_id, [task.id]), shift)


def move_with_event(writer: Writer, event: Event, start: datetime) -> None:
    _shift(writer, _open(writer, Reminder.event_id, [event.id]), start - event.start_at)


def _shift(writer: Writer, reminders: list[Reminder], shift: timedelta) -> None:
    if not shift:
        return
    for reminder in reminders:
        moment = clock.to_local(writer.session, reminder.remind_at) + shift
        writer.update(reminder, remind_at=clock.to_utc(writer.session, moment), state="pending")
