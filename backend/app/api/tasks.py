from typing import Literal

from fastapi import APIRouter

from app.api.present import tasks_out, written
from app.db import SessionDep
from app.schemas import TaskDetail, TaskIn, TaskOut, TaskPatch, Written
from app.services import tasks

View = Literal["today", "upcoming", "overdue", "completed", "all", "attention", "unscheduled"]

router = APIRouter(prefix="/api/tasks")


@router.get("")
def index(
    session: SessionDep,
    view: View | None = None,
    list_id: int | None = None,
    q: str | None = None,
) -> list[TaskOut]:
    return tasks_out(session, tasks.find(session, view=view, list_id=list_id, search=q))


@router.get("/{task_id}")
def show(task_id: int, session: SessionDep) -> TaskDetail:
    out = tasks_out(session, [tasks.get(session, task_id)])[0]
    children = tasks_out(session, tasks.subtasks(session, task_id))
    return TaskDetail(**out.model_dump(), subtasks=children)


@router.post("", status_code=201)
def create(body: TaskIn, session: SessionDep) -> Written:
    task_id, change_set_id = tasks.create(session, body.model_dump())
    return written(session, "task", task_id, change_set_id)


@router.patch("/{task_id}")
def update(task_id: int, body: TaskPatch, session: SessionDep) -> Written:
    values = body.model_dump(exclude_unset=True)
    complete_subtasks = values.pop("complete_subtasks", None)
    change_set_id = tasks.update(session, task_id, values, complete_subtasks=complete_subtasks)
    moved = bool({"planned_date", "start_time", "duration_min"} & values.keys())
    return written(session, "task", task_id, change_set_id, check=moved)


@router.delete("/{task_id}")
def delete(task_id: int, session: SessionDep) -> Written:
    return Written(id=task_id, change_set_id=tasks.delete(session, task_id))
