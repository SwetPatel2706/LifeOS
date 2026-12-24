from fastapi import APIRouter

from app.api.present import event_out, written
from app.db import SessionDep
from app.schemas import EventIn, EventOut, EventPatch, Written
from app.services import events, reminders

router = APIRouter(prefix="/api/events")


@router.get("/{event_id}")
def show(event_id: int, session: SessionDep) -> EventOut:
    return event_out(session, events.get(session, event_id))


@router.post("", status_code=201)
def create(body: EventIn, session: SessionDep) -> Written:
    remind_at = None
    if body.remind:
        remind_at = reminders.before(session, body.start_at)
        reminders.check_time(session, remind_at)
    values = body.model_dump(exclude={"remind"})
    event_id, change_set_id = events.create(session, values, remind_at=remind_at)
    return written(session, "event", event_id, change_set_id)


@router.patch("/{event_id}")
def update(event_id: int, body: EventPatch, session: SessionDep) -> Written:
    values = body.model_dump(exclude_unset=True)
    change_set_id = events.update(session, event_id, values)
    moved = bool({"start_at", "end_at"} & values.keys())
    return written(session, "event", event_id, change_set_id, check=moved)


@router.delete("/{event_id}")
def delete(event_id: int, session: SessionDep) -> Written:
    return Written(id=event_id, change_set_id=events.delete(session, event_id))
