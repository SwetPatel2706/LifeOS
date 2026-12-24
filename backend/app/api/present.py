"""Rows from the services in the shape the API returns."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Event, Task
from app.schemas import ConflictOut, EventOut, TaskOut, Written
from app.services import calendar, clock, tasks


def tasks_out(session: Session, rows: list[Task]) -> list[TaskOut]:
    at = clock.local_now(session)
    progress = tasks.subtask_progress(session, [task.id for task in rows])
    parent_ids = {task.parent_id for task in rows if task.parent_id is not None}
    titles = dict(session.execute(select(Task.id, Task.title).where(Task.id.in_(parent_ids))).all())
    result = []
    for task in rows:
        out = TaskOut.model_validate(task)
        out.overdue = tasks.is_overdue(task, at)
        out.parent_title = titles.get(task.parent_id)
        out.subtasks_done, out.subtasks_total = progress.get(task.id, (0, 0))
        result.append(out)
    return result


def event_out(session: Session, event: Event) -> EventOut:
    return EventOut(
        id=event.id,
        title=event.title,
        description=event.description,
        location=event.location,
        start_at=clock.to_local(session, event.start_at),
        end_at=clock.to_local(session, event.end_at),
    )


def written(
    session: Session,
    kind: calendar.Kind,
    item_id: int,
    change_set_id: int | None,
    *,
    check: bool = True,
) -> Written:
    """`check` looks for overlaps, which only matters when the write set a time."""
    found = calendar.conflicts(session, kind, item_id) if check else []
    return Written(
        id=item_id,
        change_set_id=change_set_id,
        conflicts=[ConflictOut(title=other.title, minutes=minutes) for other, minutes in found],
    )
