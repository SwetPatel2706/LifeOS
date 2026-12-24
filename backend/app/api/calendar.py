from datetime import date
from typing import Literal

from fastapi import APIRouter

from app.api.present import event_out, tasks_out
from app.db import SessionDep
from app.errors import DomainError
from app.schemas import CalendarOut, SlotOut
from app.services import calendar

router = APIRouter(prefix="/api/calendar")


@router.get("")
def index(start: date, end: date, session: SessionDep) -> CalendarOut:
    """Events and timed tasks from `start` up to, not including, `end`."""
    if not 0 < (end - start).days <= 62:
        raise DomainError("Ask for between 1 and 62 days.")
    span = calendar.day_range(start, end)
    return CalendarOut(
        events=[event_out(session, event) for event in calendar.events_between(session, *span)],
        tasks=tasks_out(session, calendar.tasks_between(session, *span)),
    )


@router.get("/next-slot")
def next_slot(kind: Literal["event", "task"], id: int, session: SessionDep) -> SlotOut | None:
    slot = calendar.next_slot(session, kind, id)
    return SlotOut(start=slot.start, end=slot.end) if slot else None
