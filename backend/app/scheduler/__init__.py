"""Finds free time and places tasks in it. Plain functions: no database, no clock, no model.

All times are wall-clock times in the user's timezone, without tzinfo.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

DEFAULT_MINUTES = 60
PRIORITIES = {"high": 0, "medium": 1, "low": 2, "none": 3}


@dataclass(frozen=True, order=True)
class Slot:
    start: datetime
    end: datetime


@dataclass(frozen=True)
class WorkHours:
    days: frozenset[int]  # ISO weekdays, Monday is 1
    start: time
    end: time


@dataclass(frozen=True)
class PlanTask:
    id: int
    minutes: int = DEFAULT_MINUTES
    due_date: date | None = None
    due_time: time | None = None
    priority: str = "none"

    @property
    def deadline(self) -> datetime | None:
        """A task with only a due date may be finished until that day ends."""
        if self.due_date is None:
            return None
        if self.due_time is None:
            return datetime.combine(self.due_date, time()) + timedelta(days=1)
        return datetime.combine(self.due_date, self.due_time)


@dataclass(frozen=True)
class Plan:
    placed: dict[int, Slot]
    unplaced: list[int]
    at_risk: list[int]  # finishes after its deadline, or has no place before it


def overlap(a: Slot, b: Slot) -> timedelta:
    """How long two slots overlap. Slots that only touch do not."""
    return max(min(a.end, b.end) - max(a.start, b.start), timedelta())


def find_free_slots(
    start: datetime,
    end: datetime,
    duration: timedelta,
    busy: Iterable[Slot],
    hours: WorkHours,
) -> list[Slot]:
    """Every gap of at least `duration` in working hours between `start` and `end`, in order."""
    if duration <= timedelta():
        raise ValueError("duration must be positive")
    blocks = sorted(busy)
    free = []
    day = start.date()
    while day <= end.date():
        if day.isoweekday() in hours.days:
            cursor = max(start, datetime.combine(day, hours.start))
            close = min(end, datetime.combine(day, hours.end))
            for block in blocks:
                if block.end <= cursor:
                    continue
                if block.start >= close:
                    break
                if block.start - cursor >= duration:
                    free.append(Slot(cursor, block.start))
                cursor = block.end
            if close - cursor >= duration:
                free.append(Slot(cursor, close))
        day += timedelta(days=1)
    return free


def plan(
    tasks: Iterable[PlanTask],
    start: datetime,
    end: datetime,
    busy: Iterable[Slot],
    hours: WorkHours,
) -> Plan:
    """Place each task in the first gap that fits. Busy time is never moved."""

    def order(task: PlanTask):
        deadline = task.deadline or datetime.max
        return (deadline > start, deadline, PRIORITIES[task.priority], task.minutes, task.id)

    taken = list(busy)
    placed: dict[int, Slot] = {}
    unplaced, at_risk = [], []
    for task in sorted(tasks, key=order):
        duration = timedelta(minutes=task.minutes)
        gaps = find_free_slots(start, end, duration, taken, hours)
        if gaps:
            slot = Slot(gaps[0].start, gaps[0].start + duration)
            placed[task.id] = slot
            taken.append(slot)
            late = task.deadline is not None and slot.end > task.deadline
        else:
            unplaced.append(task.id)
            late = task.deadline is not None and task.deadline <= end
        if late:
            at_risk.append(task.id)
    return Plan(placed, unplaced, at_risk)
