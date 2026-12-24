"""The change log in a form the Activity screen can show."""

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import ChangeSet, TaskList
from app.services import clock
from app.services.changes import ENTITIES

SHOWN = ("title", "name", "list_id", "status", "priority", "due_date", "due_time",
         "planned_date", "start_time", "duration_min", "start_at", "end_at", "location",
         "description", "remind_at", "working_days", "work_start", "work_end",
         "default_reminder_min", "ask_every_change")  # fmt: skip
WEEKDAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


def recent(session: Session, actor: str | None = None, limit: int = 100) -> list[dict]:
    query = select(ChangeSet).options(selectinload(ChangeSet.changes))
    if actor:
        query = query.where(ChangeSet.actor == actor)
    change_sets = session.scalars(query.order_by(ChangeSet.id.desc()).limit(limit)).all()
    list_names = dict(session.execute(select(TaskList.id, TaskList.name)).all())

    def shown(field: str, value):
        if field == "list_id":
            return list_names.get(value)
        if field in ("start_at", "end_at", "remind_at"):
            return clock.to_local(session, datetime.fromisoformat(value)).isoformat()
        if field == "working_days":
            return ", ".join(WEEKDAYS[day - 1] for day in value)
        if field == "ask_every_change":
            return "on" if value else "off"
        return value

    result = []
    for change_set in change_sets:
        items = []
        for change in change_set.changes:
            entity = session.get_one(ENTITIES[change.entity_type], change.entity_id)
            fields = []
            if change.before is not None:
                fields = [
                    {
                        "field": name,
                        "before": shown(name, change.before.get(name)),
                        "after": shown(name, change.after.get(name)),
                    }
                    for name in SHOWN
                    if change.before.get(name) != change.after.get(name)
                ]
            items.append(
                {
                    "entity_type": change.entity_type,
                    "entity_id": change.entity_id,
                    "label": getattr(entity, "title", None) or getattr(entity, "name", "Settings"),
                    "fields": fields,
                }
            )
        result.append(
            {
                "id": change_set.id,
                "actor": change_set.actor,
                "summary": change_set.summary,
                "created_at": change_set.created_at,
                "undone_at": change_set.undone_at,
                "items": items,
            }
        )
    return result
