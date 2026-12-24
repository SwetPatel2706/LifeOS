from datetime import date
from typing import Any

from pydantic import Field, NaiveDatetime
from sqlalchemy.orm import Session

from app.agent.tools.base import ACTOR, Action, Args, Preview
from app.agent.tools.tasks import REMINDER_NOTE, reminder_time
from app.models import Reminder
from app.services import clock, events, reminders, tasks


def reminder_card(session: Session, reminder: Reminder) -> dict[str, Any]:
    moment = clock.to_local(session, reminder.remind_at).isoformat()
    return {"id": reminder.id, "title": reminder.title, "remind_at": moment}


class ListReminders(Args):
    pass


def list_reminders(session: Session, args: ListReminders) -> dict[str, Any]:
    return {"reminders": [reminder_card(session, row) for row in reminders.pending(session)]}


class SetReminder(Args):
    task_id: int | None = Field(None, description="Give either task_id or event_id.")
    event_id: int | None = None
    remind_at: date | NaiveDatetime = Field(
        description="The day the user said, YYYY-MM-DD. Add a time, YYYY-MM-DDTHH:MM, "
        "only if they said one."
    )


def set_reminder(session: Session, args: SetReminder) -> dict[str, Any]:
    reminder_id, change_set_id = reminders.set_for(
        session,
        reminder_time(session, args.remind_at),
        task_id=args.task_id,
        event_id=args.event_id,
        actor=ACTOR,
    )
    return {
        "action": "set",
        "kind": "reminder",
        "item": reminder_card(session, reminders.get(session, reminder_id)),
        "change_set_id": change_set_id,
        "note": REMINDER_NOTE,
    }


def preview_set(session: Session, args: SetReminder) -> Preview:
    title = "Reminder"
    if args.task_id:
        title = tasks.get(session, args.task_id).title
    elif args.event_id:
        title = events.get(session, args.event_id).title
    moment = reminder_time(session, args.remind_at).isoformat()
    fields = [{"field": "remind_at", "before": None, "after": moment}]
    return Preview("create", "reminder", title, fields)


class DeleteReminder(Args):
    reminder_id: int


def delete_reminder(session: Session, args: DeleteReminder) -> dict[str, Any]:
    card = reminder_card(session, reminders.get(session, args.reminder_id))
    change_set_id = reminders.delete(session, args.reminder_id, ACTOR)
    return {"action": "deleted", "kind": "reminder", "item": card, "change_set_id": change_set_id}


def preview_delete(session: Session, args: DeleteReminder) -> Preview:
    title = reminders.get(session, args.reminder_id).title
    return Preview("delete", "reminder", title, significant=True)


ACTIONS = [
    Action("list_reminders", "Reminders still to come.", ListReminders, list_reminders),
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
