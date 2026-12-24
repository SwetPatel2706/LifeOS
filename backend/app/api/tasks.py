from typing import Literal

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import SessionDep
from app.models import Task
from app.schemas import TaskDetail, TaskIn, TaskOut, TaskPatch, Written
from app.services import clock, tasks

router = APIRouter(prefix="/api/tasks")


def present(session: Session, rows: list[Task]) -> list[TaskOut]:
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


@router.get("")
def index(
    session: SessionDep,
    view: Literal["today", "upcoming", "overdue", "completed", "all"] | None = None,
    list_id: int | None = None,
    q: str | None = None,
) -> list[TaskOut]:
    return present(session, tasks.find(session, view=view, list_id=list_id, search=q))


@router.get("/{task_id}")
def show(task_id: int, session: SessionDep) -> TaskDetail:
    out = present(session, [tasks.get(session, task_id)])[0]
    children = present(session, tasks.subtasks(session, task_id))
    return TaskDetail(**out.model_dump(), subtasks=children)


@router.post("", status_code=201)
def create(body: TaskIn, session: SessionDep) -> Written:
    task_id, change_set_id = tasks.create(session, body.model_dump())
    return Written(id=task_id, change_set_id=change_set_id)


@router.patch("/{task_id}")
def update(task_id: int, body: TaskPatch, session: SessionDep) -> Written:
    values = body.model_dump(exclude_unset=True)
    complete_subtasks = values.pop("complete_subtasks", None)
    change_set_id = tasks.update(session, task_id, values, complete_subtasks=complete_subtasks)
    return Written(id=task_id, change_set_id=change_set_id)


@router.delete("/{task_id}")
def delete(task_id: int, session: SessionDep) -> Written:
    return Written(id=task_id, change_set_id=tasks.delete(session, task_id))
