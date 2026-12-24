from datetime import date, datetime, time, timedelta
from typing import Any, Literal

from pydantic import Field, NaiveDatetime
from sqlalchemy.orm import Session

from app.agent.tools.base import ACTOR, Action, Args, Preview, count, difference
from app.errors import DomainError
from app.models import Task
from app.scheduler import DEFAULT_MINUTES, Slot
from app.schemas import Duration, Priority, Title
from app.services import calendar, clock, lists, reminders, tasks

SHOWN_SAME = 3
SHOWN = 50
ON_CALENDAR = ("planned_date", "start_time", "duration_min")


def task_card(session: Session, task: Task) -> dict[str, Any]:
    """A task without its empty fields, for the model and for the cards on screen."""
    values = {
        "id": task.id,
        "title": task.title,
        "list": lists.get(session, task.list_id).name,
        "status": task.status,
        "priority": None if task.priority == "none" else task.priority,
        "due_date": task.due_date,
        "due_time": task.due_time,
        "planned_date": task.planned_date,
        "start_time": task.start_time,
        "duration_min": task.duration_min,
        "parent_id": task.parent_id,
        "overdue": tasks.is_overdue(task, clock.local_now(session)) or None,
    }
    return {name: value for name, value in values.items() if value is not None}


def written(session: Session, verb: str, task_id: int, change_set_id: int | None) -> dict[str, Any]:
    found = calendar.conflicts(session, "task", task_id)
    return {
        "action": verb,
        "kind": "task",
        "item": task_card(session, tasks.get(session, task_id)),
        "change_set_id": change_set_id,
        "conflicts": [{"title": other.title, "minutes": minutes} for other, minutes in found],
    }


def reminder_time(
    session: Session, when: date | datetime, start: datetime | None = None
) -> datetime:
    """A day without a time means a bit before the start that day, or when working hours begin."""
    if not isinstance(when, datetime):
        same_day = start is not None and start.date() == when
        when = reminders.before(session, start) if same_day else reminders.on_day(session, when)
    reminders.check_time(session, when)
    return when


class ListTasks(Args):
    search: str | None = Field(None, description="Words in the title. Leave out to list all.")
    view: Literal["today", "upcoming", "overdue", "completed", "all"] | None = Field(
        None, description="today = planned for today, upcoming = due after today."
    )
    list_id: int | None = Field(None, description="Only tasks in this list.")


def list_tasks(session: Session, args: ListTasks) -> dict[str, Any]:
    # A search without a view looks everywhere, subtasks included.
    view = args.view or (None if args.search else "all")
    found = tasks.find(session, view=view, list_id=args.list_id, search=args.search)
    result = {"tasks": [task_card(session, task) for task in found[:SHOWN]], "total": len(found)}
    if args.search and not found:
        result["hint"] = "Nothing matched. Try one distinctive word, or list all tasks."
    return result


class CreateTask(Args):
    title: Title
    list_id: int | None = Field(None, description="Leave out for Inbox.")
    parent_id: int | None = Field(None, description="Only for a subtask: the id of its task.")
    description: str | None = None
    priority: Priority | None = None
    due_date: date | None = Field(None, description="Deadline, YYYY-MM-DD.")
    due_time: time | None = Field(None, description="Time of the deadline, HH:MM.")
    planned_date: date | None = Field(None, description="Day it will be done, YYYY-MM-DD.")
    start_time: time | None = Field(None, description="Start time on that day, HH:MM.")
    duration_min: Duration | None = Field(None, description="Length in minutes.")
    remind_at: date | NaiveDatetime | None = Field(
        None,
        description="Only when the user asks to be reminded. The day they said, YYYY-MM-DD. "
        "Add a time, YYYY-MM-DDTHH:MM, only if they said one.",
    )
    is_new: bool = Field(
        False, description="Only true when the user wants another task with a similar title."
    )


def _refuse_duplicate(session: Session, args: CreateTask) -> None:
    """Time for "my essay" belongs to the essay task. Small models tend to add a second one."""
    if args.start_time is None or args.parent_id is not None or args.is_new:
        return
    same = [t for t in tasks.find(session, search=args.title) if t.completed_at is None]
    if same:
        found = ", ".join(f'"{task.title}" (task_id {task.id})' for task in same[:SHOWN_SAME])
        raise DomainError(
            f"Nothing was created. Already there: {found}. Use update_task to give it this time, "
            "or create_task with is_new=true if the user wants another one."
        )


def create_task(session: Session, args: CreateTask) -> dict[str, Any]:
    _refuse_duplicate(session, args)
    remind_at = start = None
    if args.planned_date and args.start_time:
        start = datetime.combine(args.planned_date, args.start_time)
    if args.remind_at:
        remind_at = reminder_time(session, args.remind_at, start)
    values = args.given("remind_at", "is_new")
    task_id, change_set_id = tasks.create(session, values, ACTOR, remind_at=remind_at)
    result = written(session, "created", task_id, change_set_id)
    if remind_at:
        result["remind_at"] = remind_at.isoformat()
    return result


def preview_create(session: Session, args: CreateTask) -> Preview:
    fields = [
        {"field": name, "before": None, "after": str(value)}
        for name, value in args.given("title", "list_id", "parent_id", "is_new").items()
    ]
    return Preview("create", "task", args.title, fields)


class UpdateTask(Args):
    task_id: int
    title: Title | None = None
    list_id: int | None = Field(None, description="Move to this list.")
    description: str | None = None
    priority: Priority | None = None
    due_date: date | None = Field(None, description="Deadline, YYYY-MM-DD.")
    due_time: time | None = Field(None, description="Time of the deadline, HH:MM.")
    planned_date: date | None = Field(None, description="Day it will be done, YYYY-MM-DD.")
    start_time: time | None = Field(None, description="Start time on that day, HH:MM.")
    duration_min: Duration | None = Field(None, description="Length in minutes.")
    clear: list[Literal["due_date", "due_time", "planned_date", "start_time", "duration_min"]] = (
        Field([], description="Fields to empty, for example planned_date to unschedule.")
    )


def _new_values(args: UpdateTask) -> dict[str, Any]:
    return args.given("task_id", "clear") | dict.fromkeys(args.clear)


def update_task(session: Session, args: UpdateTask) -> dict[str, Any]:
    change_set_id = tasks.update(session, args.task_id, _new_values(args), actor=ACTOR)
    return written(session, "updated", args.task_id, change_set_id)


def preview_update(session: Session, args: UpdateTask) -> Preview:
    task = tasks.get(session, args.task_id)
    after = _new_values(args)
    # Removing a date removes its time too.
    for day, moment in (("due_date", "due_time"), ("planned_date", "start_time")):
        if day in after and after[day] is None:
            after[moment] = None
    before = {name: getattr(task, name) for name in after}
    fields = difference(before, after)
    for line in fields:
        if line["field"] == "list_id":
            line["before"] = lists.get(session, line["before"]).name
            line["after"] = lists.get(session, line["after"]).name
    changed = {line["field"] for line in fields}
    retimed = bool(changed & set(ON_CALENDAR))

    note = ""
    new = {name: after.get(name, getattr(task, name)) for name in ON_CALENDAR}
    if retimed and new["planned_date"] and new["start_time"]:
        start = datetime.combine(new["planned_date"], new["start_time"])
        end = start + timedelta(minutes=new["duration_min"] or DEFAULT_MINUTES)
        found = calendar.overlaps(session, Slot(start, end), ("task", task.id))
        note = overlap_note(found)
    return Preview(
        "edit",
        "task",
        task.title,
        fields,
        note,
        touches={("task", task.id)},
        significant=retimed and task.start_time is not None,
    )


def overlap_note(found: list[tuple[calendar.Block, int]]) -> str:
    return "Overlaps " + ", ".join(other.title for other, _ in found) if found else ""


class CompleteTask(Args):
    task_id: int
    done: bool = Field(True, description="false to reopen a finished task.")
    complete_subtasks: bool | None = Field(
        None, description="Only after the user answered what to do with unfinished subtasks."
    )


def complete_task(session: Session, args: CompleteTask) -> dict[str, Any]:
    change_set_id = tasks.update(
        session,
        args.task_id,
        {"status": "done" if args.done else "todo"},
        complete_subtasks=args.complete_subtasks,
        actor=ACTOR,
    )
    return written(session, "completed" if args.done else "reopened", args.task_id, change_set_id)


def preview_complete(session: Session, args: CompleteTask) -> Preview:
    task = tasks.get(session, args.task_id)
    status = "done" if args.done else "todo"
    touches = {("task", task.id)}
    note = ""
    if args.done and args.complete_subtasks:
        children = [child for child in tasks.subtasks(session, task.id) if child.status == "todo"]
        touches |= {("task", child.id) for child in children}
        note = f"And {count(len(children), 'subtask')}" if children else ""
    fields = difference({"status": task.status}, {"status": status})
    return Preview("edit", "task", task.title, fields, note, touches=touches)


class DeleteTask(Args):
    task_id: int


def delete_task(session: Session, args: DeleteTask) -> dict[str, Any]:
    card = task_card(session, tasks.get(session, args.task_id))
    change_set_id = tasks.delete(session, args.task_id, ACTOR)
    return {"action": "deleted", "kind": "task", "item": card, "change_set_id": change_set_id}


def preview_delete(session: Session, args: DeleteTask) -> Preview:
    task = tasks.get(session, args.task_id)
    children = len(tasks.subtasks(session, task.id))
    note = f"And its {count(children, 'subtask')}" if children else ""
    return Preview("delete", "task", task.title, note=note, significant=True)


ACTIONS = [
    Action("list_tasks", "Find tasks and their ids.", ListTasks, list_tasks),
    Action(
        "create_task",
        "Create one new task. Call once per task. For something that already exists, "
        "use update_task.",
        CreateTask,
        create_task,
        preview_create,
    ),
    Action(
        "update_task",
        "Change one existing task. Give only the fields that change.",
        UpdateTask,
        update_task,
        preview_update,
    ),
    Action("complete_task", "Mark a task as done.", CompleteTask, complete_task, preview_complete),
    Action(
        "delete_task",
        "Delete a task. The app asks the user to confirm.",
        DeleteTask,
        delete_task,
        preview_delete,
    ),
]
