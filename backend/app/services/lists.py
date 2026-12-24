from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import DomainError, NotFound
from app.models import Task, TaskList
from app.services.changes import Writer, now


def inbox(session: Session) -> TaskList:
    return session.scalars(select(TaskList).where(TaskList.is_inbox)).one()


def get(session: Session, list_id: int) -> TaskList:
    task_list = session.get(TaskList, list_id)
    if task_list is None or task_list.deleted_at is not None:
        raise NotFound("That list does not exist.")
    return task_list


def overview(session: Session) -> list[tuple[TaskList, int, int]]:
    """Each list with its number of unfinished tasks and of all tasks."""
    live = (Task.list_id == TaskList.id) & Task.deleted_at.is_(None)
    query = (
        select(
            TaskList,
            func.count(Task.id).filter(Task.status == "todo", Task.parent_id.is_(None)),
            func.count(Task.id),
        )
        .outerjoin(Task, live)
        .where(TaskList.deleted_at.is_(None))
        .group_by(TaskList.id)
        .order_by(TaskList.is_inbox.desc(), TaskList.position, TaskList.id)
    )
    return [tuple(row) for row in session.execute(query)]


def create(session: Session, name: str, actor: str = "user") -> tuple[int, int | None]:
    writer = Writer(session, actor)
    last = session.scalar(select(func.max(TaskList.position))) or 0
    task_list = TaskList(name=name, is_inbox=False, position=last + 1)
    writer.create(task_list)
    return task_list.id, writer.commit(f'Created list "{name}"')


def rename(session: Session, list_id: int, name: str, actor: str = "user") -> int | None:
    task_list = get(session, list_id)
    if task_list.is_inbox:
        raise DomainError("Inbox cannot be renamed.")
    old = task_list.name
    writer = Writer(session, actor)
    writer.update(task_list, name=name)
    return writer.commit(f'Renamed list "{old}" to "{name}"')


def delete(session: Session, list_id: int, tasks: str, actor: str = "user") -> int | None:
    """`tasks` is "move" (to Inbox) or "delete"."""
    task_list = get(session, list_id)
    if task_list.is_inbox:
        raise DomainError("Inbox cannot be deleted.")
    writer = Writer(session, actor)
    deleted = now()
    members = session.scalars(
        select(Task).where(Task.list_id == list_id, Task.deleted_at.is_(None))
    ).all()
    for task in members:
        if tasks == "delete":
            writer.update(task, deleted_at=deleted)
        else:
            writer.update(task, list_id=inbox(session).id)
    writer.update(task_list, deleted_at=deleted)
    outcome = "deleted" if tasks == "delete" else "moved to Inbox"
    note = f" ({len(members)} tasks {outcome})" if members else ""
    return writer.commit(f'Deleted list "{task_list.name}"{note}')
