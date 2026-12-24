from fastapi import APIRouter

from app.db import SessionDep
from app.models import TaskList
from app.schemas import FinishIn, ReminderIn, ReminderOut, ShownIn, SnoozeIn, Written
from app.services import clock, reminders

router = APIRouter(prefix="/api/reminders")


@router.get("")
def index(session: SessionDep) -> list[ReminderOut]:
    result = []
    for reminder in reminders.active(session):
        target = reminders.item(session, reminder)
        in_list = session.get_one(TaskList, target.list_id).name if reminder.task_id else None
        starts_at = None if reminder.task_id else clock.to_local(session, target.start_at)
        result.append(
            ReminderOut(
                id=reminder.id,
                task_id=reminder.task_id,
                event_id=reminder.event_id,
                title=target.title,
                list_name=in_list,
                starts_at=starts_at,
                remind_at=clock.to_local(session, reminder.remind_at),
                snoozed=reminder.state == "snoozed",
                due=reminders.is_due(session, reminder),
                new=reminders.is_new(session, reminder),
            )
        )
    return result


@router.post("", status_code=201)
def create(body: ReminderIn, session: SessionDep) -> Written:
    reminder_id, change_set_id = reminders.set_for(
        session, body.remind_at, task_id=body.task_id, event_id=body.event_id
    )
    return Written(id=reminder_id, change_set_id=change_set_id)


@router.post("/shown", status_code=204)
def shown(body: ShownIn, session: SessionDep) -> None:
    reminders.mark_shown(session, body.ids)


@router.post("/{reminder_id}/done")
def done(reminder_id: int, body: FinishIn, session: SessionDep) -> Written:
    change_set_id = reminders.finish(session, reminder_id, complete_subtasks=body.complete_subtasks)
    return Written(id=reminder_id, change_set_id=change_set_id)


@router.post("/{reminder_id}/snooze")
def snooze(reminder_id: int, body: SnoozeIn, session: SessionDep) -> Written:
    change_set_id = reminders.snooze(session, reminder_id, body.until)
    return Written(id=reminder_id, change_set_id=change_set_id)


@router.delete("/{reminder_id}")
def delete(reminder_id: int, session: SessionDep) -> Written:
    return Written(id=reminder_id, change_set_id=reminders.delete(session, reminder_id))
