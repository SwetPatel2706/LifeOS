from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.errors import Conflict, DomainError, NotFound
from app.models import Reminder, Task
from app.services import attached, clock, lists
from app.services.changes import Writer, now

VIEWS = ("today", "upcoming", "overdue", "completed", "all", "attention", "unscheduled")
# An unplanned task needs attention this many days before it is due.
ATTENTION_DAYS = 2


def get(session: Session, task_id: int) -> Task:
    task = session.get(Task, task_id)
    if task is None or task.deleted_at is not None:
        raise NotFound("That task does not exist.")
    return task


def subtasks(session: Session, task_id: int) -> list[Task]:
    query = select(Task).where(Task.parent_id == task_id, Task.deleted_at.is_(None))
    return list(session.scalars(query.order_by(Task.id)))


def is_overdue(task: Task, at: datetime) -> bool:
    """A date-only task is overdue once that day ends."""
    if task.status == "done" or task.due_date is None:
        return False
    if task.due_time is None:
        return task.due_date < at.date()
    return datetime.combine(task.due_date, task.due_time) < at


def _overdue_filter(at: datetime):
    today, moment = at.date(), at.time()
    return (Task.status == "todo") & or_(
        Task.due_date < today, (Task.due_date == today) & (Task.due_time < moment)
    )


def _view_filter(view: str, at: datetime):
    todo = Task.status == "todo"
    match view:
        case "today":
            return todo & (Task.planned_date == at.date())
        case "attention":
            # Pending but not in today's plan: overdue, missed, or due soon without a day.
            soon = at.date() + timedelta(days=ATTENTION_DAYS)
            return (
                todo
                & Task.planned_date.is_distinct_from(at.date())
                & or_(
                    _overdue_filter(at),
                    Task.planned_date < at.date(),
                    Task.planned_date.is_(None) & (Task.due_date <= soon),
                )
            )
        case "unscheduled":
            return todo & Task.start_time.is_(None) & Task.parent_id.is_(None)
        case "upcoming":
            return todo & (Task.due_date > at.date())
        case "overdue":
            return _overdue_filter(at)
        case "completed":
            return Task.status == "done"
        case "all":
            return Task.parent_id.is_(None)
    raise DomainError(f"Unknown view: {view}")


def find(
    session: Session,
    *,
    view: str | None = None,
    list_id: int | None = None,
    search: str | None = None,
) -> list[Task]:
    query = select(Task).where(Task.deleted_at.is_(None))
    if view:
        query = query.where(_view_filter(view, clock.local_now(session)))
    if list_id is not None:
        lists.get(session, list_id)
        query = query.where(Task.list_id == list_id, Task.parent_id.is_(None))
    if search:
        query = query.where(Task.title.icontains(search, autoescape=True))
    if view == "completed":
        query = query.order_by(Task.completed_at.desc(), Task.id.desc())
    else:
        query = query.order_by(
            Task.due_date.asc().nulls_last(), Task.due_time.asc().nulls_last(), Task.id
        )
    return list(session.scalars(query))


def view_counts(session: Session) -> dict[str, int]:
    at = clock.local_now(session)
    counts = {}
    for view in ("today", "upcoming", "overdue"):
        query = select(func.count(Task.id)).where(Task.deleted_at.is_(None), _view_filter(view, at))
        counts[view] = session.scalar(query) or 0
    return counts


def subtask_progress(session: Session, ids: list[int]) -> dict[int, tuple[int, int]]:
    query = (
        select(Task.parent_id, func.count().filter(Task.status == "done"), func.count())
        .where(Task.parent_id.in_(ids), Task.deleted_at.is_(None))
        .group_by(Task.parent_id)
    )
    return {parent: (done, total) for parent, done, total in session.execute(query)}


def _check_times(values: dict[str, Any], task: Task | None) -> None:
    """A time needs its date. Removing a date removes the time with it."""
    for day, clock_time, label in (
        ("due_date", "due_time", "due time needs a due date"),
        ("planned_date", "start_time", "start time needs a day"),
    ):
        date_value: date | None = values.get(day, getattr(task, day, None))
        time_value: time | None = values.get(clock_time, getattr(task, clock_time, None))
        if date_value is None and time_value is not None:
            if values.get(clock_time) is not None:
                raise DomainError(f"A {label}.")
            values[clock_time] = None


def create(
    session: Session,
    values: dict[str, Any],
    actor: str = "user",
    *,
    remind_at: datetime | None = None,
) -> tuple[int, int | None]:
    """`remind_at` is a wall-clock time. The reminder is part of the same change."""
    values = dict(values)
    parent_id = values.get("parent_id")
    if parent_id is not None:
        parent = get(session, parent_id)
        if parent.parent_id is not None:
            raise DomainError("A subtask cannot have subtasks.")
        values["list_id"] = parent.list_id
    elif values.get("list_id") is None:
        values["list_id"] = lists.inbox(session).id
    else:
        lists.get(session, values["list_id"])
    _check_times(values, None)
    writer = Writer(session, actor)
    task = Task(**values)
    writer.create(task)
    if remind_at is not None:
        moment = clock.to_utc(session, remind_at)
        writer.create(Reminder(task_id=task.id, title=task.title, remind_at=moment))
    kind = "subtask" if parent_id is not None else "task"
    return task.id, writer.commit(f'Added {kind} "{task.title}"')


def update(
    session: Session,
    task_id: int,
    values: dict[str, Any],
    *,
    complete_subtasks: bool | None = None,
    actor: str = "user",
) -> int | None:
    task = get(session, task_id)
    values = dict(values)
    _check_times(values, task)
    writer = Writer(session, actor)
    children = subtasks(session, task_id)

    new_list = values.get("list_id")
    if new_list is not None and new_list != task.list_id:
        if task.parent_id is not None:
            raise DomainError("A subtask stays in the same list as its task.")
        lists.get(session, new_list)
        for child in children:
            writer.update(child, list_id=new_list)

    status = values.get("status")
    if status is not None and status != task.status:
        values["completed_at"] = now() if status == "done" else None
        open_children = [child for child in children if child.status == "todo"]
        if status == "done" and open_children:
            if complete_subtasks is None:
                raise Conflict(
                    "open_subtasks",
                    "This task has unfinished subtasks.",
                    count=len(open_children),
                )
            if complete_subtasks:
                for child in open_children:
                    writer.update(child, status="done", completed_at=values["completed_at"])
                attached.close(writer, [child.id for child in open_children])
        if status == "done":
            attached.close(writer, [task.id])

    attached.move_with_task(writer, task, values)
    summary = _describe(task, values)
    writer.update(task, **values)
    return writer.commit(summary)


def _describe(task: Task, values: dict[str, Any]) -> str:
    title = values.get("title", task.title)
    if values.get("status") not in (None, task.status):
        verb = "Completed" if values["status"] == "done" else "Reopened"
        return f'{verb} "{title}"'
    return f'Edited "{title}"'


def delete(session: Session, task_id: int, actor: str = "user") -> int | None:
    task = get(session, task_id)
    writer = Writer(session, actor)
    deleted = now()
    children = subtasks(session, task_id)
    for entity in [task, *children]:
        writer.update(entity, deleted_at=deleted)
    count = len(children)
    note = f" and {count} subtask{'s' if count > 1 else ''}" if count else ""
    return writer.commit(f'Deleted "{task.title}"{note}')
