"""Undo restores the values a change set altered, and only those."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import Conflict, NotFound
from app.models import ChangeSet, Event, Reminder, Task, TaskList, UserSettings
from app.services import lists
from app.services.changes import ENTITIES, Entity, now, restore, snapshot

# Set by the system alongside another field, so a difference alone is not a user's change.
BOOKKEEPING = {"completed_at", "deleted_at"}


def _label(entity: Entity) -> str:
    if isinstance(entity, UserSettings):
        return "Settings"
    return entity.name if isinstance(entity, TaskList) else entity.title


def _newer_changes(session: Session, change_set: ChangeSet) -> list[str]:
    """What was changed again since, as labels to show the user."""
    created = {(c.entity_type, c.entity_id) for c in change_set.changes if c.before is None}
    changed = []
    for change in change_set.changes:
        entity = session.get_one(ENTITIES[change.entity_type], change.entity_id)
        current = snapshot(entity)
        if change.before is None:
            differs = current != change.after or _has_new_members(session, entity, created)
        else:
            touched = {k for k, v in change.after.items() if change.before.get(k) != v}
            differs = any(current[k] != change.after[k] for k in touched - BOOKKEEPING)
            # Deleted or restored by a later action. Settings are never deleted.
            gone = current.get("deleted_at") is not None
            differs = differs or gone != (change.after.get("deleted_at") is not None)
        if differs:
            changed.append(_label(entity))
    return changed


def _has_new_members(session: Session, entity: Entity, created: set) -> bool:
    """Whether a created list or task has since gained tasks that undoing would affect."""
    if isinstance(entity, Event | Reminder):
        return False
    column = Task.parent_id if isinstance(entity, Task) else Task.list_id
    query = select(Task.id).where(column == entity.id, Task.deleted_at.is_(None))
    return any(("task", task_id) not in created for task_id in session.scalars(query))


def undo(session: Session, change_set_id: int, *, force: bool = False) -> None:
    change_set = session.get(ChangeSet, change_set_id, with_for_update=True)
    if change_set is None:
        raise NotFound("That change does not exist.")
    if change_set.undone_at is not None:
        raise Conflict("already_undone", "This was already undone.")
    if not force and (changed := _newer_changes(session, change_set)):
        raise Conflict(
            "changed_since",
            "Some of this was changed again afterwards. Undo anyway and overwrite it?",
            items=changed,
        )
    touched: list[Entity] = []
    for change in reversed(change_set.changes):
        entity = session.get_one(ENTITIES[change.entity_type], change.entity_id)
        if change.before is None:
            entity.deleted_at = now()
        else:
            for name, value in change.before.items():
                if change.after.get(name) != value:
                    restore(entity, name, value)
        touched.append(entity)
    session.flush()
    _repair(session, touched)
    change_set.undone_at = now()
    session.commit()


def _repair(session: Session, touched: list[Entity]) -> None:
    """Keep the rules true when undo overrides newer changes."""
    inbox_id = lists.inbox(session).id
    for entity in touched:
        if isinstance(entity, Event | Reminder | UserSettings):
            continue
        if isinstance(entity, TaskList):
            if entity.deleted_at is not None:
                query = select(Task).where(Task.list_id == entity.id, Task.deleted_at.is_(None))
                for task in session.scalars(query):
                    task.list_id = inbox_id
            continue
        if entity.deleted_at is not None:
            query = select(Task).where(Task.parent_id == entity.id, Task.deleted_at.is_(None))
            for child in session.scalars(query):
                child.deleted_at = entity.deleted_at
            continue
        if entity.parent_id is not None:
            parent = session.get_one(Task, entity.parent_id)
            if parent.deleted_at is not None:
                entity.parent_id = None
            else:
                entity.list_id = parent.list_id
        if session.get_one(TaskList, entity.list_id).deleted_at is not None:
            entity.list_id = inbox_id
        query = select(Task).where(Task.parent_id == entity.id, Task.deleted_at.is_(None))
        for child in session.scalars(query):
            child.list_id = entity.list_id
