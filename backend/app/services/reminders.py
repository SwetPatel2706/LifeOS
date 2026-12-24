from datetime import date, datetime, timedelta
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import DomainError, NotFound
from app.models import Event, Reminder, Task, UserSettings
from app.services import calendar, clock, events, tasks
from app.services.changes import Writer, now

Snooze = Literal["10min", "1hour", "tomorrow"]


class ChooseTime(DomainError):
    """No usable default, so the user has to say when."""

    code = "choose_time"


def get(session: Session, reminder_id: int) -> Reminder:
    reminder = session.get(Reminder, reminder_id)
    if reminder is None or reminder.deleted_at is not None:
        raise NotFound("That reminder does not exist.")
    return reminder


def active(session: Session) -> list[Reminder]:
    """Due and still to come, without those of deleted or finished items."""
    query = (
        select(Reminder)
        .outerjoin(Task, Reminder.task_id == Task.id)
        .outerjoin(Event, Reminder.event_id == Event.id)
        .where(
            Reminder.deleted_at.is_(None),
            Reminder.state != "done",
            Task.deleted_at.is_(None),
            Task.status.is_distinct_from("done"),
            Event.deleted_at.is_(None),
        )
    )
    return list(session.scalars(query.order_by(Reminder.remind_at, Reminder.id)))


def item(session: Session, reminder: Reminder) -> Task | Event:
    """Its title is the current one. The reminder keeps the title it was made with."""
    if reminder.task_id:
        return session.get_one(Task, reminder.task_id)
    return session.get_one(Event, reminder.event_id)


def check_time(session: Session, remind_at: datetime) -> None:
    if remind_at <= clock.local_now(session):
        raise ChooseTime("That reminder time has already passed. Choose a later one.")


def before(session: Session, start: datetime) -> datetime:
    """The default time for something that starts then, or its start when that is too soon."""
    minutes = session.get_one(UserSettings, 1).default_reminder_min
    moment = start - timedelta(minutes=minutes)
    return moment if moment > clock.local_now(session) else start


def on_day(session: Session, day: date) -> datetime:
    """A day without a time means the start of working hours."""
    return datetime.combine(day, calendar.work_hours(session).start)


def default_time(session: Session, target: Task | Event) -> datetime:
    if isinstance(target, Event):
        return before(session, clock.to_local(session, target.start_at))
    day, moment = target.planned_date, target.start_time
    if day is None:
        day, moment = target.due_date, target.due_time
    if day is None:
        raise ChooseTime("Choose when to be reminded: this task has no day yet.")
    return before(session, datetime.combine(day, moment)) if moment else on_day(session, day)


def set_for(
    session: Session,
    remind_at: datetime | None = None,
    *,
    task_id: int | None = None,
    event_id: int | None = None,
    actor: str = "user",
) -> tuple[int, int | None]:
    """An item has one open reminder, so setting it again moves it. No time means the default."""
    if (task_id is None) == (event_id is None):
        raise DomainError("A reminder belongs to one task or one event.")
    target = tasks.get(session, task_id) if task_id else events.get(session, event_id)
    if isinstance(target, Task) and target.status == "done":
        raise DomainError("That task is already done.")
    remind_at = remind_at or default_time(session, target)
    check_time(session, remind_at)
    moment = clock.to_utc(session, remind_at)
    query = select(Reminder).where(
        Reminder.task_id == task_id if task_id else Reminder.event_id == event_id,
        Reminder.deleted_at.is_(None),
        Reminder.state != "done",
    )
    reminder = session.scalars(query).first()
    writer = Writer(session, actor)
    if reminder:
        writer.update(reminder, remind_at=moment, state="pending")
        return reminder.id, writer.commit(f'Moved the reminder for "{target.title}"')
    reminder = Reminder(task_id=task_id, event_id=event_id, title=target.title, remind_at=moment)
    writer.create(reminder)
    return reminder.id, writer.commit(f'Set a reminder for "{target.title}"')


def finish(
    session: Session, reminder_id: int, *, complete_subtasks: bool | None = None
) -> int | None:
    """Completes the task. For an event it only closes the reminder."""
    reminder = get(session, reminder_id)
    if reminder.task_id:
        values = {"status": "done"}
        return tasks.update(session, reminder.task_id, values, complete_subtasks=complete_subtasks)
    writer = Writer(session)
    writer.update(reminder, state="done")
    return writer.commit(f'Closed the reminder for "{item(session, reminder).title}"')


def snooze(session: Session, reminder_id: int, until: Snooze) -> int | None:
    reminder = get(session, reminder_id)
    if reminder.state == "done":
        raise DomainError("That reminder is already closed.")
    at = clock.local_now(session).replace(second=0, microsecond=0)
    if until == "tomorrow":
        moment = on_day(session, at.date() + timedelta(days=1))
    else:
        moment = at + timedelta(minutes=10 if until == "10min" else 60)
    writer = Writer(session)
    writer.update(reminder, remind_at=clock.to_utc(session, moment), state="snoozed")
    return writer.commit(f'Snoozed the reminder for "{item(session, reminder).title}"')


def is_due(session: Session, reminder: Reminder) -> bool:
    return clock.to_local(session, reminder.remind_at) <= clock.local_now(session)


def is_new(session: Session, reminder: Reminder) -> bool:
    """Due, and not shown since it came due. Moving it makes it new again."""
    shown = reminder.shown_at and clock.to_local(session, reminder.shown_at)
    return is_due(session, reminder) and (
        shown is None or shown < clock.to_local(session, reminder.remind_at)
    )


def mark_shown(session: Session, ids: list[int]) -> None:
    """Not a change the user made, so it is not in the change log."""
    at = clock.to_utc(session, clock.local_now(session))
    for reminder in session.scalars(select(Reminder).where(Reminder.id.in_(ids))):
        reminder.shown_at = at
    session.commit()


def delete(session: Session, reminder_id: int, actor: str = "user") -> int | None:
    reminder = get(session, reminder_id)
    writer = Writer(session, actor)
    writer.update(reminder, deleted_at=now())
    return writer.commit(f'Deleted the reminder for "{item(session, reminder).title}"')
