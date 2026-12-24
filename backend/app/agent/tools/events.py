from datetime import date, datetime, timedelta
from typing import Any

from pydantic import Field, NaiveDatetime
from sqlalchemy.orm import Session

from app.agent.tools.base import ACTOR, Action, Args, Preview, difference
from app.agent.tools.tasks import overlap_note, task_card
from app.errors import DomainError
from app.models import Event
from app.scheduler import DEFAULT_MINUTES, Slot
from app.schemas import Duration, Location, Title
from app.services import calendar, clock, events

MOMENT = "YYYY-MM-DDTHH:MM, in the user's own time."
LOOK_AHEAD = timedelta(days=14)
MAX_DAYS = 62


def event_card(session: Session, event: Event) -> dict[str, Any]:
    card = {
        "id": event.id,
        "title": event.title,
        "start_at": clock.to_local(session, event.start_at),
        "end_at": clock.to_local(session, event.end_at),
        "location": event.location,
    }
    return {
        name: value.isoformat() if hasattr(value, "isoformat") else value
        for name, value in card.items()
        if value != ""
    }


def written(session: Session, verb: str, event_id: int, change_set_id: int | None) -> dict:
    found = calendar.conflicts(session, "event", event_id)
    return {
        "action": verb,
        "kind": "event",
        "item": event_card(session, events.get(session, event_id)),
        "change_set_id": change_set_id,
        "conflicts": [{"title": other.title, "minutes": minutes} for other, minutes in found],
    }


def _check_range(start: date, end: date) -> None:
    if end < start:
        raise DomainError("The last day is before the first day.")
    if (end - start).days > MAX_DAYS:
        raise DomainError(f"Ask for at most {MAX_DAYS} days at a time.")


class Days(Args):
    start: date = Field(description="First day, YYYY-MM-DD.")
    end: date = Field(description="Last day, YYYY-MM-DD. The same as start for one day.")


def list_events(session: Session, args: Days) -> dict[str, Any]:
    _check_range(args.start, args.end)
    first, last = calendar.day_range(args.start, args.end)
    last += date.resolution
    events_found = calendar.events_between(session, first, last)
    tasks_found = calendar.tasks_between(session, first, last)
    result: dict[str, Any] = {
        "events": [event_card(session, event) for event in events_found],
        "tasks": [task_card(session, task) for task in tasks_found],
    }
    # Asked about the wrong day: show what comes next, so "my meeting" is still found.
    until = last + LOOK_AHEAD
    if not events_found:
        later = calendar.events_between(session, last, until)
        result["next_events"] = [event_card(session, event) for event in later[:5]]
    if not tasks_found:
        planned = calendar.tasks_between(session, last, until)
        result["next_tasks"] = [task_card(session, task) for task in planned[:5]]
    return result


class CreateEvent(Args):
    title: Title
    start_at: NaiveDatetime = Field(description=MOMENT)
    end_at: NaiveDatetime | None = Field(
        None, description=MOMENT + " Leave out if not said: it is then one hour long."
    )

    @property
    def end(self) -> datetime:
        return self.end_at or self.start_at + timedelta(minutes=DEFAULT_MINUTES)

    location: Location | None = None
    description: str | None = None


def create_event(session: Session, args: CreateEvent) -> dict[str, Any]:
    event_id, change_set_id = events.create(session, args.given() | {"end_at": args.end}, ACTOR)
    return written(session, "created", event_id, change_set_id)


def preview_create(session: Session, args: CreateEvent) -> Preview:
    fields = [
        {"field": name, "before": None, "after": value.isoformat() if "_at" in name else value}
        for name, value in (args.given("title") | {"end_at": args.end}).items()
    ]
    note = overlap_note(calendar.overlaps(session, Slot(args.start_at, args.end)))
    return Preview("create", "event", args.title, fields, note)


class UpdateEvent(Args):
    event_id: int
    title: Title | None = None
    start_at: NaiveDatetime | None = Field(
        None,
        description=MOMENT + " Keep the event's own day if only a time was said. "
        "The length stays the same.",
    )
    end_at: NaiveDatetime | None = Field(None, description=MOMENT)
    location: Location | None = None
    description: str | None = None


def _new_values(session: Session, args: UpdateEvent) -> dict[str, Any]:
    values = args.given("event_id")
    if args.start_at and not args.end_at:
        event = events.get(session, args.event_id)
        values["end_at"] = args.start_at + (event.end_at - event.start_at)
    return values


def update_event(session: Session, args: UpdateEvent) -> dict[str, Any]:
    change_set_id = events.update(session, args.event_id, _new_values(session, args), ACTOR)
    return written(session, "updated", args.event_id, change_set_id)


def preview_update(session: Session, args: UpdateEvent) -> Preview:
    event = events.get(session, args.event_id)
    times = {
        "start_at": clock.to_local(session, event.start_at),
        "end_at": clock.to_local(session, event.end_at),
    }
    after = _new_values(session, args)
    before = {name: times.get(name, getattr(event, name)) for name in after}
    fields = difference(before, after)
    new = times | {name: value for name, value in after.items() if name in times}
    retimed = any(line["field"] in times for line in fields)
    note = ""
    if retimed:
        slot = Slot(new["start_at"], new["end_at"])
        note = overlap_note(calendar.overlaps(session, slot, ("event", event.id)))
    return Preview(
        "edit",
        "event",
        event.title,
        fields,
        note,
        touches={("event", event.id)},
        significant=retimed,
    )


class DeleteEvent(Args):
    event_id: int


def delete_event(session: Session, args: DeleteEvent) -> dict[str, Any]:
    card = event_card(session, events.get(session, args.event_id))
    change_set_id = events.delete(session, args.event_id, ACTOR)
    return {"action": "deleted", "kind": "event", "item": card, "change_set_id": change_set_id}


def preview_delete(session: Session, args: DeleteEvent) -> Preview:
    event = events.get(session, args.event_id)
    start = clock.to_local(session, event.start_at)
    note = f"{start:%a} {start.day} {start:%b}, {start:%H:%M}"
    return Preview("delete", "event", event.title, note=note, significant=True)


class FindFreeSlots(Days):
    duration_min: Duration = Field(60, description="Length needed, in minutes.")


def find_free_slots(session: Session, args: FindFreeSlots) -> dict[str, Any]:
    _check_range(args.start, args.end)
    slots = calendar.free_slots(session, args.start, args.end, args.duration_min)
    return {
        "free": [{"start": s.start.isoformat(), "end": s.end.isoformat()} for s in slots[:20]],
        "total": len(slots),
    }


ACTIONS = [
    Action(
        "list_events",
        "What is on the calendar on these days: events and tasks with a time.",
        Days,
        list_events,
    ),
    Action(
        "create_event",
        "Add something that happens at a fixed time, such as a class, exam or meeting.",
        CreateEvent,
        create_event,
        preview_create,
    ),
    Action(
        "update_event",
        "Change or move one event. The app asks the user to approve a new time.",
        UpdateEvent,
        update_event,
        preview_update,
    ),
    Action(
        "delete_event",
        "Delete an event. The app asks the user to confirm.",
        DeleteEvent,
        delete_event,
        preview_delete,
    ),
    Action(
        "find_free_slots",
        "Free time within working hours, when the user leaves the time open.",
        FindFreeSlots,
        find_free_slots,
    ),
]
