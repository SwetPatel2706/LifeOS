from datetime import date, datetime
from typing import Any

from pydantic import Field, NaiveDatetime
from sqlalchemy.orm import Session

from app.agent.tools.base import ACTOR, Action, Args, Preview
from app.agent.tools.tasks import reminder_time
from app.errors import DomainError
from app.models import Event, Reminder, Task
from app.services import calendar, clock, events, reminders, tasks


def reminder_card(session: Session, reminder: Reminder) -> dict[str, Any]:
    moment = clock.to_local(session, reminder.remind_at).isoformat()
    return {
        "id": reminder.id,
        "title": reminders.item(session, reminder).title,
        "remind_at": moment,
    }


class ListReminders(Args):
    pass


def list_reminders(session: Session, args: ListReminders) -> dict[str, Any]:
    return {"reminders": [reminder_card(session, row) for row in reminders.active(session)]}


class SetReminder(Args):
    task_id: int | None = Field(None, description="Give either task_id or event_id.")
    event_id: int | None = None
    remind_at: date | NaiveDatetime | None = Field(
        None,
        description="The day the user said, YYYY-MM-DD. Add a time, YYYY-MM-DDTHH:MM, "
        "only if they said one. Leave out if they said neither: the app picks the time.",
    )


def _target(session: Session, args: SetReminder) -> Task | Event:
    if (args.task_id is None) == (args.event_id is None):
        raise DomainError("Give either task_id or event_id.")
    if args.task_id:
        return tasks.get(session, args.task_id)
    return events.get(session, args.event_id)


def _moment(session: Session, args: SetReminder) -> datetime:
    target = _target(session, args)
    if args.remind_at is None:
        return reminders.default_time(session, target)
    if isinstance(target, Event):
        start = clock.to_local(session, target.start_at)
    else:
        start = calendar.task_slot(target).start if target.start_time else None
    return reminder_time(session, args.remind_at, start)


def set_reminder(session: Session, args: SetReminder) -> dict[str, Any]:
    reminder_id, change_set_id = reminders.set_for(
        session,
        _moment(session, args),
        task_id=args.task_id,
        event_id=args.event_id,
        actor=ACTOR,
    )
    return {
        "action": "set",
        "kind": "reminder",
        "item": reminder_card(session, reminders.get(session, reminder_id)),
        "change_set_id": change_set_id,
    }


def preview_set(session: Session, args: SetReminder) -> Preview:
    title = _target(session, args).title
    fields = [{"field": "remind_at", "before": None, "after": _moment(session, args).isoformat()}]
    return Preview("create", "reminder", title, fields)


class DeleteReminder(Args):
    reminder_id: int


def delete_reminder(session: Session, args: DeleteReminder) -> dict[str, Any]:
    card = reminder_card(session, reminders.get(session, args.reminder_id))
    change_set_id = reminders.delete(session, args.reminder_id, ACTOR)
    return {"action": "deleted", "kind": "reminder", "item": card, "change_set_id": change_set_id}


def preview_delete(session: Session, args: DeleteReminder) -> Preview:
    title = reminders.item(session, reminders.get(session, args.reminder_id)).title
    return Preview("delete", "reminder", title, significant=True)


ACTIONS = [
    Action(
        "list_reminders", "Reminders that are due or still to come.", ListReminders, list_reminders
    ),
    Action(
        "set_reminder",
        "Set or move the reminder of an existing task or event. "
        "For a new task, use remind_at of create_task instead.",
        SetReminder,
        set_reminder,
        preview_set,
    ),
    Action(
        "delete_reminder",
        "Delete a reminder. The app asks the user to confirm.",
        DeleteReminder,
        delete_reminder,
        preview_delete,
    ),
]
