from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session

from app.errors import DomainError, NotFound
from app.models import Event, Reminder
from app.services import attached, clock
from app.services.changes import Writer, now


def get(session: Session, event_id: int) -> Event:
    event = session.get(Event, event_id)
    if event is None or event.deleted_at is not None:
        raise NotFound("That event does not exist.")
    return event


def _stored(session: Session, values: dict[str, Any]) -> dict[str, Any]:
    """Callers give wall-clock times. The database keeps UTC."""
    return {
        name: clock.to_utc(session, value) if isinstance(value, datetime) else value
        for name, value in values.items()
    }


def _check_order(start: datetime, end: datetime) -> None:
    if end <= start:
        raise DomainError("An event must end after it starts.")


def create(
    session: Session,
    values: dict[str, Any],
    actor: str = "user",
    *,
    remind_at: datetime | None = None,
) -> tuple[int, int | None]:
    """`remind_at` is a wall-clock time. The reminder is part of the same change."""
    event = Event(**_stored(session, values))
    _check_order(event.start_at, event.end_at)
    writer = Writer(session, actor)
    writer.create(event)
    if remind_at is not None:
        moment = clock.to_utc(session, remind_at)
        writer.create(Reminder(event_id=event.id, title=event.title, remind_at=moment))
    return event.id, writer.commit(f'Added event "{event.title}"')


def update(
    session: Session, event_id: int, values: dict[str, Any], actor: str = "user"
) -> int | None:
    event = get(session, event_id)
    values = _stored(session, values)
    _check_order(values.get("start_at", event.start_at), values.get("end_at", event.end_at))
    writer = Writer(session, actor)
    if "start_at" in values:
        attached.move_with_event(writer, event, values["start_at"])
    writer.update(event, **values)
    return writer.commit(f'Edited event "{event.title}"')


def delete(session: Session, event_id: int, actor: str = "user") -> int | None:
    event = get(session, event_id)
    writer = Writer(session, actor)
    writer.update(event, deleted_at=now())
    return writer.commit(f'Deleted event "{event.title}"')
