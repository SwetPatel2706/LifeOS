"""What is on the calendar: events and timed tasks, and the time left between them."""

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import DomainError
from app.models import Event, Task, UserSettings
from app.scheduler import DEFAULT_MINUTES, Slot, WorkHours, find_free_slots, overlap
from app.services import clock, events, tasks

Kind = Literal["event", "task"]
SEARCH_DAYS = 14


@dataclass(frozen=True)
class Block:
    kind: Kind
    id: int
    title: str
    slot: Slot


def work_hours(session: Session) -> WorkHours:
    row = session.get_one(UserSettings, 1)
    return WorkHours(frozenset(row.working_days), row.work_start, row.work_end)


def events_between(session: Session, start: datetime, end: datetime) -> list[Event]:
    query = select(Event).where(
        Event.deleted_at.is_(None),
        Event.start_at < clock.to_utc(session, end),
        Event.end_at > clock.to_utc(session, start),
    )
    return list(session.scalars(query.order_by(Event.start_at, Event.id)))


def tasks_between(session: Session, start: datetime, end: datetime) -> list[Task]:
    """Timed tasks, finished ones included."""
    query = select(Task).where(
        Task.deleted_at.is_(None),
        Task.start_time.is_not(None),
        # A task lasts a day at most, so one from the day before may reach into the range.
        Task.planned_date >= start.date() - timedelta(days=1),
        Task.planned_date <= end.date(),
    )
    rows = session.scalars(query.order_by(Task.planned_date, Task.start_time, Task.id))
    return [task for task in rows if overlap(_task_slot(task), Slot(start, end))]


def _task_slot(task: Task) -> Slot:
    start = datetime.combine(task.planned_date, task.start_time)
    return Slot(start, start + timedelta(minutes=task.duration_min or DEFAULT_MINUTES))


def _event_block(session: Session, event: Event) -> Block:
    slot = Slot(clock.to_local(session, event.start_at), clock.to_local(session, event.end_at))
    return Block("event", event.id, event.title, slot)


def _task_block(task: Task) -> Block:
    return Block("task", task.id, task.title, _task_slot(task))


def block(session: Session, kind: Kind, item_id: int) -> Block | None:
    """None for a task without a time, or one that is done and so takes no time."""
    if kind == "event":
        return _event_block(session, events.get(session, item_id))
    task = tasks.get(session, item_id)
    return _task_block(task) if task.start_time and task.status == "todo" else None


def busy(session: Session, start: datetime, end: datetime) -> list[Block]:
    blocks = [_event_block(session, event) for event in events_between(session, start, end)]
    blocks += [
        _task_block(task) for task in tasks_between(session, start, end) if task.status == "todo"
    ]
    return sorted(blocks, key=lambda item: item.slot)


def conflicts(session: Session, kind: Kind, item_id: int) -> list[tuple[Block, int]]:
    """What overlaps this item, and by how many minutes."""
    item = block(session, kind, item_id)
    return overlaps(session, item.slot, (kind, item_id)) if item else []


def overlaps(
    session: Session, slot: Slot, ignore: tuple[Kind, int] | None = None
) -> list[tuple[Block, int]]:
    """What is already in this slot, and by how many minutes."""
    return [
        (other, int(overlap(slot, other.slot).total_seconds() // 60))
        for other in busy(session, slot.start, slot.end)
        if (other.kind, other.id) != ignore
    ]


def free_slots(session: Session, start: date, end: date, minutes: int) -> list[Slot]:
    """Free working time from `start` to `end`, both included, but never in the past."""
    first, last = day_range(start, end + timedelta(days=1))
    first = max(first, _next_quarter(clock.local_now(session)))
    if last <= first:
        return []
    taken = [item.slot for item in busy(session, first, last)]
    return find_free_slots(first, last, timedelta(minutes=minutes), taken, work_hours(session))


def next_slot(session: Session, kind: Kind, item_id: int) -> Slot | None:
    """The first free time for this item from where it is now, but never in the past."""
    item = block(session, kind, item_id)
    if item is None:
        raise DomainError("That task has no time on the calendar.")
    duration = item.slot.end - item.slot.start
    start = max(item.slot.start, _next_quarter(clock.local_now(session)))
    end = datetime.combine(start.date() + timedelta(days=SEARCH_DAYS), time())
    others = [
        other.slot
        for other in busy(session, start, end)
        if (other.kind, other.id) != (kind, item_id)
    ]
    gaps = find_free_slots(start, end, duration, others, work_hours(session))
    return Slot(gaps[0].start, gaps[0].start + duration) if gaps else None


def _next_quarter(at: datetime) -> datetime:
    past = timedelta(minutes=at.minute % 15, seconds=at.second, microseconds=at.microsecond)
    return at - past + timedelta(minutes=15) if past else at


def day_range(start: date, end: date) -> tuple[datetime, datetime]:
    """Whole days, with `end` left out."""
    return datetime.combine(start, time()), datetime.combine(end, time())
