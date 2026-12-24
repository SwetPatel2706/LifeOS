"""The change log. Every write goes through `Writer`, so every write can be undone."""

from datetime import UTC, date, datetime, time
from typing import Any

from sqlalchemy.orm import Session

from app.models import Change, ChangeSet, Event, Reminder, Task, TaskList, UserSettings

Entity = Task | TaskList | Event | Reminder | UserSettings
ENTITIES: dict[str, type[Entity]] = {
    "task": Task,
    "list": TaskList,
    "event": Event,
    "reminder": Reminder,
    "settings": UserSettings,
}


def now() -> datetime:
    return datetime.now().astimezone()


def snapshot(entity: Entity) -> dict[str, Any]:
    """The row as JSON-safe values, without the columns that are not a user's change."""
    values = {}
    for column in entity.__table__.columns:
        if column.name in ("id", "created_at", "shown_at"):
            continue
        value = getattr(entity, column.name)
        if isinstance(value, datetime):
            # One form for the same moment, whichever timezone it was read in.
            value = value.astimezone(UTC)
        values[column.name] = value.isoformat() if isinstance(value, date | time) else value
    return values


def restore(entity: Entity, name: str, value: Any) -> None:
    """Set one column from its snapshot form."""
    if value is not None:
        kind = entity.__table__.columns[name].type.python_type
        if kind in (date, time, datetime):
            value = kind.fromisoformat(value)
    setattr(entity, name, value)


class Writer:
    """Collects the rows touched by one action and saves them as one change set."""

    def __init__(self, session: Session, actor: str = "user"):
        self.session = session
        self.actor = actor
        self._before: dict[tuple[str, int], dict[str, Any] | None] = {}
        self._entities: dict[tuple[str, int], Entity] = {}

    def create(self, entity: Entity) -> None:
        self.session.add(entity)
        self.session.flush()
        key = (entity.__tablename__, entity.id)
        self._before[key] = None
        self._entities[key] = entity

    def update(self, entity: Entity, **values: Any) -> None:
        key = (entity.__tablename__, entity.id)
        if key not in self._entities:
            self._before[key] = snapshot(entity)
            self._entities[key] = entity
        for name, value in values.items():
            setattr(entity, name, value)

    def commit(self, summary: str) -> int | None:
        """Returns the change set id, or None when nothing actually changed."""
        self.session.flush()
        changes = []
        for (entity_type, entity_id), entity in self._entities.items():
            before, after = self._before[entity_type, entity_id], snapshot(entity)
            if before != after:
                changes.append(
                    Change(entity_type=entity_type, entity_id=entity_id, before=before, after=after)
                )
        change_set = None
        if changes:
            change_set = ChangeSet(actor=self.actor, summary=summary, changes=changes)
            self.session.add(change_set)
        self.session.commit()
        return change_set.id if change_set else None
