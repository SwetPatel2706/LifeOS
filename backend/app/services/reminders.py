from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import DomainError, NotFound
from app.models import Event, Reminder, Task
from app.services import clock, events, tasks
from app.services.changes import Writer, now


def get(session: Session, reminder_id: int) -> Reminder:
    reminder = session.get(Reminder, reminder_id)
    if reminder is None or reminder.deleted_at is not None:
        raise NotFound("That reminder does not exist.")
    return reminder


def pending(session: Session) -> list[Reminder]:
    """Reminders still to come, without those of deleted or finished items."""
    query = (
        select(Reminder)
        .outerjoin(Task, Reminder.task_id == Task.id)
        .outerjoin(Event, Reminder.event_id == Event.id)
        .where(
            Reminder.deleted_at.is_(None),
            Reminder.state == "pending",
            Task.deleted_at.is_(None),
            Task.status.is_distinct_from("done"),
            Event.deleted_at.is_(None),
        )
    )
    return list(session.scalars(query.order_by(Reminder.remind_at, Reminder.id)))


def check_time(session: Session, remind_at: datetime) -> None:
    if remind_at <= clock.local_now(session):
        raise DomainError("That reminder time has already passed. Choose a later one.")


def set_for(
    session: Session,
    remind_at: datetime,
    *,
    task_id: int | None = None,
    event_id: int | None = None,
    actor: str = "user",
) -> tuple[int, int | None]:
    """An item has one pending reminder, so setting it again moves it."""
    if (task_id is None) == (event_id is None):
        raise DomainError("A reminder belongs to one task or one event.")
    item = tasks.get(session, task_id) if task_id else events.get(session, event_id)
    check_time(session, remind_at)
    moment = clock.to_utc(session, remind_at)
    query = select(Reminder).where(
        Reminder.task_id == task_id if task_id else Reminder.event_id == event_id,
        Reminder.deleted_at.is_(None),
        Reminder.state == "pending",
    )
    reminder = session.scalars(query).first()
    writer = Writer(session, actor)
    if reminder:
        writer.update(reminder, remind_at=moment)
        return reminder.id, writer.commit(f'Moved the reminder for "{item.title}"')
    reminder = Reminder(task_id=task_id, event_id=event_id, title=item.title, remind_at=moment)
    writer.create(reminder)
    return reminder.id, writer.commit(f'Set a reminder for "{item.title}"')


def delete(session: Session, reminder_id: int, actor: str = "user") -> int | None:
    reminder = get(session, reminder_id)
    writer = Writer(session, actor)
    writer.update(reminder, deleted_at=now())
    return writer.commit(f'Deleted the reminder for "{reminder.title}"')
